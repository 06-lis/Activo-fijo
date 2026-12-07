import mimetypes
import os
import uuid
from django.utils.text import slugify
from django.conf import settings
from django.http import JsonResponse, FileResponse, HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.core.files.storage import FileSystemStorage
from activo.schema.auth_helper import get_authenticated_user_from_request


MAX_IMAGE_BYTES = 5 * 1024 * 1024   # 5 MB
MAX_PDF_BYTES = 15 * 1024 * 1024    # 15 MB
VALID_IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif']


def _is_valid_magic(file_obj, kind):
    pos = file_obj.tell()
    header = file_obj.read(16)
    file_obj.seek(pos)
    if kind == 'pdf':
        return header.startswith(b'%PDF-')
    if kind == 'image':
        return (
            header.startswith(b'\xff\xd8\xff') or
            header.startswith(b'\x89PNG\r\n\x1a\n') or
            header.startswith(b'GIF87a') or
            header.startswith(b'GIF89a') or
            (header.startswith(b'RIFF') and header[8:12] == b'WEBP')
        )
    return False


def _handle_upload(request, subdir, default_base, allowed_exts, max_bytes, kind):
    if not get_authenticated_user_from_request(request):
        return JsonResponse({'success': False, 'error': 'Autenticación requerida.'}, status=401)
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'Método no permitido.'}, status=405)

    file = request.FILES.get('file')
    if not file:
        return JsonResponse({'success': False, 'error': 'No se recibió ningún archivo.'}, status=400)

    ext = os.path.splitext(file.name)[1].lower()
    if ext not in allowed_exts:
        msg = 'El archivo debe ser un PDF.' if kind == 'pdf' else 'El archivo debe ser una imagen (jpg, jpeg, png, webp, gif).'
        return JsonResponse({'success': False, 'error': msg}, status=400)

    if file.size and file.size > max_bytes:
        mb = max_bytes // (1024 * 1024)
        return JsonResponse({'success': False, 'error': f'El archivo excede el tamaño máximo permitido ({mb} MB).'}, status=400)

    if not _is_valid_magic(file, kind):
        return JsonResponse({'success': False, 'error': 'El contenido del archivo no corresponde a un formato válido.'}, status=400)

    try:
        upload_dir = os.path.join(settings.MEDIA_ROOT, subdir)
        os.makedirs(upload_dir, exist_ok=True)
        base, _ = os.path.splitext(file.name)
        safe_base = slugify(base)[:20] or default_base
        unique_filename = f"{safe_base}_{uuid.uuid4().hex[:10]}{ext}"
        fs = FileSystemStorage(location=upload_dir, base_url=f'/media/{subdir}/')
        filename = fs.save(unique_filename, file)
        return JsonResponse({'success': True, 'filePath': f"/media/{subdir}/{filename}"})
    except Exception:
        return JsonResponse({'success': False, 'error': 'Error al guardar el archivo.'}, status=500)


@csrf_exempt
def upload_pdf(request):
    return _handle_upload(request, 'revaluos', 'documento', ['.pdf'], MAX_PDF_BYTES, 'pdf')


@csrf_exempt
def upload_image(request):
    return _handle_upload(request, 'vehiculos', 'vehiculo', VALID_IMAGE_EXTS, MAX_IMAGE_BYTES, 'image')


@csrf_exempt
def upload_baja_pdf(request):
    return _handle_upload(request, 'bajas', 'baja', ['.pdf'], MAX_PDF_BYTES, 'pdf')


@csrf_exempt
def upload_ingreso_image(request):
    """Sube una fotografía de ingreso o incidencia a media/ingresos/."""
    return _handle_upload(request, 'ingresos', 'ingreso', VALID_IMAGE_EXTS, MAX_IMAGE_BYTES, 'image')


def serve_protected_media(request, path):
    """Sirve archivos de MEDIA_ROOT únicamente a usuarios autenticados con JWT válido."""
    if not get_authenticated_user_from_request(request):
        return HttpResponse('Autenticación requerida.', status=401)

    media_root = os.path.abspath(str(settings.MEDIA_ROOT))
    requested = os.path.abspath(os.path.join(media_root, path.lstrip('/\\')))
    if os.path.commonpath([media_root, requested]) != media_root or not os.path.isfile(requested):
        return HttpResponse('Archivo no encontrado.', status=404)

    content_type, _ = mimetypes.guess_type(requested)
    return FileResponse(open(requested, 'rb'), content_type=content_type or 'application/octet-stream')
