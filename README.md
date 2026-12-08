# Sistema de Gestión y Control de Activo Fijo — UAGRM

Plataforma web para la administración, control patrimonial, asignación, transferencia, depreciación, bajas, reportes ejecutivos y consulta móvil mediante códigos QR de activos fijos institucionales.

---

## 1. Arquitectura y Requisitos Previos

- **Backend:** Python 3.10+ · Django 5.2 · GraphQL (`graphene-django`) · JWT (`HttpOnly`) + Protección CSRF
- **Frontend:** Node.js 18+ · React 18 · TypeScript · Apollo Client
- **Base de Datos:** PostgreSQL 14+

Estructura principal del repositorio:
- `activo-fijo-backend-main/` — API GraphQL, modelos patrimoniales, RBAC, reportes `.xlsx` y validación/compresión de archivos.
- `activo-fijo-frontend-main/` — Aplicación web React + TypeScript con proxy integrado y lector/generador de etiquetas QR y códigos de barra.
- `activo-fijo-infraestructura-main/` — Archivo opcional `docker-compose.yml` para levantar PostgreSQL en contenedor.

---

## 2. Instalación y Puesta en Marcha Paso a Paso

### Paso 1 — Crear la Base de Datos en PostgreSQL
Cree una base de datos vacía en PostgreSQL (por ejemplo `activo_fijo`):
```sql
CREATE DATABASE activo_fijo;
```

### Paso 2 — Configurar y Levantar el Backend (Django)
Abra una terminal en `activo-fijo-backend-main`:

```bash
cd activo-fijo-backend-main

# 1. Crear y activar entorno virtual
python -m venv venv
# En Windows:
venv\Scripts\activate
# En Linux / macOS:
# source venv/bin/activate

# 2. Instalar dependencias
pip install -r requirements.txt
```

Cree el archivo **`.env`** dentro de `activo-fijo-backend-main/` copiando `.env.example`:
```env
SECRET_KEY=clave-secreta-larga-y-aleatoria-para-este-entorno-1234567890abcdef
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1

DB_NAME=activo_fijo
DB_USER=postgres
DB_PASSWORD=SU_CONTRASENA_DE_POSTGRES
DB_HOST=localhost
DB_PORT=5432
DB_CONN_MAX_AGE=60

CORS_ALLOW_ALL_ORIGINS=False
CSRF_TRUSTED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
MEDIA_ROOT=./activo_fijo_media
```
*(Ajuste `DB_PORT` y `DB_PASSWORD` según su instalación local de PostgreSQL).*

Aplique las migraciones y ejecute el **comando único de carga base** (carga todos los catálogos institucionales UAGRM, grupos contables con vida útil, oficinas, estados, condiciones, roles, permisos y el usuario administrador, sin activos ni datos basura de prueba):

```bash
python manage.py migrate
python manage.py cargar_base
```

Inicie el servidor backend (escuche en `0.0.0.0:8000` si desea probar escaneo QR desde celular en la misma red Wi-Fi):
```bash
python manage.py runserver 0.0.0.0:8000
```

---

### Paso 3 — Configurar y Levantar el Frontend (React)
Abra una **segunda terminal** en `activo-fijo-frontend-main`:

```bash
cd activo-fijo-frontend-main
npm install
npm start
```

La aplicación abrirá en: **`http://localhost:3000`**

---

## 3. Credenciales Iniciales de Evaluación

Una vez ejecutado `python manage.py cargar_base`, ingrese en `http://localhost:3000` con:

| Rol | Correo | Contraseña |
| :--- | :--- | :--- |
| **Administrador General** | `admin@activo.com` | `123456` |

- Todos los **Catálogos** (Grupos contables, Oficinas/Unidades, Estados físicos, Condiciones, Tipos de activo, Materiales, Unidades, Marcas/Modelos, Motivos de baja) y **Roles/Permisos** ya se encuentran precargados.
- Los módulos transaccionales (*Activos, Vehículos, Inmuebles, Ingresos, Asignaciones, Transferencias, Incidencias y Bajas*) se entregan limpios en cero para registrar y evaluar operaciones reales desde el primer activo.

---

## 4. Prueba de Escaneo de Códigos QR desde Dispositivo Móvil (Datos Móviles 4G/5G o Wi-Fi)

El sistema soporta escaneo desde **cualquier red** (celular con datos móviles 4G/5G en una red distinta a la de la laptop, o en la misma red Wi-Fi):

- **Con datos móviles / redes distintas (Recomendado en Windows):**
  Ejecute `iniciar_servidores_con_qr.bat` en la raíz del proyecto (para detener todo luego, ejecute `DETENER_SISTEMA.bat`). Este lanzador levanta automáticamente Django, React (con cabeceras externas habilitadas) y un túnel HTTPS temporal de Cloudflare (`iniciar_tunel.py`), inyectando la URL pública `https://*.trycloudflare.com` en todos los códigos QR generados sin configuración manual.
- **En la misma red Wi-Fi (sin túnel):**
  Si levanta únicamente Django y React de forma manual, `/api/qr-config/` detecta automáticamente la IP local de la computadora.
- Al escanear cualquier etiqueta QR con la cámara del teléfono, abrirá `/consulta/<codigo>`, pedirá iniciar sesión por seguridad y mostrará la ficha completa del activo.

---

## 5. Despliegue en Producción

Para pasar a producción:
1. En `.env` del backend configure `DEBUG=False`, una `SECRET_KEY` exclusiva de 64+ caracteres, `ALLOWED_HOSTS=su-dominio.edu.bo`, `CSRF_TRUSTED_ORIGINS=https://su-dominio.edu.bo` y `MEDIA_ROOT` apuntando a un directorio fuera del árbol público.
2. Compile el frontend estático con `npm run build` dentro de `activo-fijo-frontend-main`.
3. Ejecute Django detrás de HTTPS (Nginx / IIS + Gunicorn o Waitress).
