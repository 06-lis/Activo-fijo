from django.apps import apps
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.core.management.color import no_style
from django.db import connection, transaction

from activo import models
from activo.models import rbac


class Command(BaseCommand):
    help = (
        "Carga la base limpia del sistema para evaluación o despliegue inicial: "
        "Catálogos institucionales (Grupos, Oficinas, Estados, Condiciones, Marcas, etc.), "
        "Roles, Permisos y usuario Administrador (sin activos ni movimientos de prueba)."
    )

    def handle(self, *args, **options):
        self.stdout.write("Cargando catálogos institucionales, roles, permisos y usuarios base...")

        with transaction.atomic():
            call_command("loaddata", "base_catalogos.json", verbosity=0)

            # Asegurar credenciales del administrador principal
            admin_user = rbac.in_usuario.objects.filter(correo__iexact="admin@activo.com").first()
            if admin_user:
                admin_user.estado = "ACTIVO"
                admin_user.two_factor_enabled = False
                admin_user.otp_secret = None
                admin_user.set_password("123456")
                admin_user.save()

            # Sincronizar secuencias de claves primarias en PostgreSQL para evitar colisiones al crear nuevos registros
            app_models = list(apps.get_app_config("activo").get_models())
            reset_sql = connection.ops.sequence_reset_sql(no_style(), app_models)
            if reset_sql:
                with connection.cursor() as cursor:
                    for sql in reset_sql:
                        cursor.execute(sql)

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("=" * 64))
        self.stdout.write(self.style.SUCCESS("  BASE INICIAL CARGADA EXITOSAMENTE"))
        self.stdout.write(self.style.SUCCESS("=" * 64))
        self.stdout.write(f"  Grupos contables:   {models.in_grupo.objects.count()}")
        self.stdout.write(f"  Oficinas / Sedes:   {models.in_oficina.objects.count()}")
        self.stdout.write(f"  Estados / Condic.:  {models.in_estado.objects.count()} / {models.in_condicion.objects.count()}")
        self.stdout.write(f"  Marcas / Modelos:   {models.in_marca.objects.count()} / {models.in_modelo.objects.count()}")
        self.stdout.write(f"  Roles / Permisos:   {rbac.in_rol.objects.count()} / {rbac.in_permiso.objects.count()}")
        self.stdout.write(f"  Usuarios activos:   {rbac.in_usuario.objects.filter(estado='ACTIVO').count()}")
        self.stdout.write("")
        self.stdout.write(self.style.WARNING("  Credenciales de acceso administrador:"))
        self.stdout.write("    Correo:      admin@activo.com")
        self.stdout.write("    Contraseña:  123456")
        self.stdout.write("=" * 64)
