import json
import os
import socket
from django.contrib import admin
from django.urls import path, re_path
from graphene_django.views import GraphQLView
from django.views.decorators.csrf import ensure_csrf_cookie
from django.utils.decorators import method_decorator
from django.conf import settings
from django.http import JsonResponse
from activo.views import (
    upload_pdf,
    upload_image,
    upload_baja_pdf,
    upload_ingreso_image,
    serve_protected_media,
)
from activo.reportes_xlsx import export_reporte_xlsx

def _is_pid_running(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == 'nt':
        try:
            import ctypes
            PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
            STILL_ACTIVE = 259
            handle = ctypes.windll.kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
            if not handle:
                return False
            exit_code = ctypes.c_ulong()
            ok = ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code))
            ctypes.windll.kernel32.CloseHandle(handle)
            return bool(ok and exit_code.value == STILL_ACTIVE)
        except Exception:
            return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def qr_config_api(request):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8', 80))
        local_ip = s.getsockname()[0]
    except Exception:
        local_ip = '127.0.0.1'
    finally:
        s.close()

    tunnel_url = None
    here = os.path.dirname(os.path.abspath(__file__))
    candidates = [
        os.path.join(str(settings.BASE_DIR), 'tunnel_url.txt'),
        os.path.join(os.path.dirname(here), 'tunnel_url.txt'),
        os.path.join(here, 'tunnel_url.txt'),
    ]
    for tunnel_file in candidates:
        if os.path.exists(tunnel_file):
            try:
                with open(tunnel_file, 'r', encoding='utf-8') as f:
                    raw = f.read().strip()
                if '|' in raw:
                    pid_str, url_part = raw.split('|', 1)
                    if url_part.startswith('http') and _is_pid_running(int(pid_str)):
                        tunnel_url = url_part.strip()
                        break
                elif raw.startswith('http'):
                    tunnel_url = raw
                    break
            except Exception:
                pass

    return JsonResponse({
        'local_ip': local_ip,
        'local_url': f"http://{local_ip}:3000",
        'tunnel_url': tunnel_url,
        'recommended_url': tunnel_url or f"http://{local_ip}:3000"
    })

@ensure_csrf_cookie
def csrf_token_api(request):
    return JsonResponse({'ok': True})


class CustomGraphQLView(GraphQLView):
    @method_decorator(ensure_csrf_cookie)
    def dispatch(self, request, *args, **kwargs):
        response = super().dispatch(request, *args, **kwargs)
        
        # Si la ejecución de Graphene dejó un token para setear
        if hasattr(request, 'jwt_cookie_to_set'):
            # En producción, usa secure=True
            secure = not settings.DEBUG
            response.set_cookie(
                'jwt_token',
                request.jwt_cookie_to_set,
                httponly=True,
                samesite='Lax',
                secure=secure,
                max_age=86400  # 1 día
            )
            
        # Si se indicó cerrar sesión
        if hasattr(request, 'jwt_cookie_to_delete'):
            response.delete_cookie('jwt_token')
            
        return response

urlpatterns = [
    path('admin/', admin.site.urls),
    path('graphql/', CustomGraphQLView.as_view(graphiql=settings.DEBUG)),
    path('api/csrf/', csrf_token_api, name='csrf_token_api'),
    path('api/qr-config/', qr_config_api, name='qr_config_api'),
    path('upload/', upload_pdf, name='upload_pdf'),
    path('upload_image/', upload_image, name='upload_image'),
    path('upload_ingreso_image/', upload_ingreso_image, name='upload_ingreso_image'),
    path('upload_baja/', upload_baja_pdf, name='upload_baja_pdf'),
    path('export_reporte_xlsx/', export_reporte_xlsx, name='export_reporte_xlsx'),
    re_path(r'^media/(?P<path>.*)$', serve_protected_media, name='protected_media'),
]
