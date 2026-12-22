# Bionic Reader & Focus Ruler

Extensión ligera para navegadores Chromium (**Google Chrome** y **Brave**, Manifest V3) diseñada para facilitar la lectura rápida y mantener la concentración en cualquier sitio web.

## Características principales

- **Bionic Reading seguro**: Resalta en negrita las primeras letras de cada palabra para guiar la vista más rápido. Procesa únicamente nodos de texto visibles sin romper enlaces, scripts, estilos, bloques de código ni campos de formulario, y permite activar o desactivar el efecto restaurando el DOM original de forma limpia.
- **Regla de Enfoque (Focus Ruler) con 2 modos**:
  - **Banda resaltada**: Muestra una franja luminosa configurable (color, altura y opacidad) que sigue al cursor verticalmente para no perder el renglón.
  - **Foco oscuro**: Atenúa el resto de la pantalla por encima y por debajo de la banda activa para aislar la línea que estás leyendo.
- **Atajo rápido `Alt + B`**: Activa o desactiva Bionic Reading al instante desde cualquier pestaña sin necesidad de abrir el menú emergente.
- **Persistencia automática con `chrome.storage.sync`**: Guarda tus preferencias (estado de activación, intensidad, modo de regla de enfoque, altura y opacidad) y las sincroniza entre sesiones y dispositivos vinculados a tu perfil.

## Estructura de archivos

```text
extension_bionic_reading/
├── manifest.json        # Configuración Manifest V3, permisos e inyección de scripts
├── content.js           # Motor de Bionic Reading seguro, Regla de Enfoque y atajo Alt + B
├── styles.css           # Estilos aislados para el resaltado biónico y la regla de enfoque
├── popup.html           # Interfaz del menú emergente de la extensión
├── popup.css            # Estilos del popup
├── popup.js             # Lógica de controles y sincronización con chrome.storage.sync
├── icons/
│   ├── icon16.png       # Icono 16×16 px (barra de herramientas)
│   ├── icon48.png       # Icono 48×48 px (página de extensiones)
│   └── icon128.png      # Icono 128×128 px (tienda / vistas grandes)
└── README.md            # Documentación e instrucciones de instalación
```

## Instalación en Modo Desarrollador

No requiere compilación ni dependencias externas.

### En Google Chrome

1. Abre Google Chrome y escribe `chrome://extensions` en la barra de direcciones (pulsa **Enter**).
2. Activa el interruptor **Modo de desarrollador** en la esquina superior derecha.
3. Haz clic en el botón **Cargar descomprimida** (*Load unpacked*) en la esquina superior izquierda.
4. Selecciona la carpeta raíz del proyecto (`extension_bionic_reading`).
5. (Opcional) Haz clic en el icono de piezas de puzle en la barra superior de Chrome y fija **Bionic Reader & Focus Ruler** para tener acceso rápido.

### En Brave

1. Abre Brave y escribe `brave://extensions` en la barra de direcciones (pulsa **Enter**).
2. Activa el interruptor **Modo de desarrollador** en la esquina superior derecha.
3. Haz clic en el botón **Cargar descomprimida** (*Load unpacked*).
4. Selecciona la carpeta raíz del proyecto (`extension_bionic_reading`).
5. (Opcional) Fija la extensión desde el menú de extensiones de la barra de herramientas.

## Uso rápido

- Haz clic en el icono de **Bionic Reader & Focus Ruler** para abrir el panel de control y ajustar Bionic Reading o la Regla de Enfoque.
- Pulsa **`Alt + B`** en cualquier página web para alternar Bionic Reading al instante.
- Recarga cualquier pestaña que ya estuviera abierta antes de instalar la extensión para que se apliquen los scripts.
