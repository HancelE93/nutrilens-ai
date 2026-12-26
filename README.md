<div align="center">

<br />

# NutriLens-AI
### Escáner Fit de Etiquetas Nutricionales y SmartPantry con Gemini Vision (PWA)

Aplicación **Web & PWA instalable** diseñada para personas fitness y conscientes de su salud: escanea con cámara o galería **etiquetas del supermercado** (para recibir un **Fit Score `0–100`**, semáforo, macros escalables y alertas de ingredientes ocultos), **platos de comida servidos** (estimación visual de calorías y macros) o **ingredientes de tu nevera** (para generar recetas Fit con calorías y proteína).

<p>
  <a href="https://nutrilens-ai-jade.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/🚀_App_en_Vivo-nutrilens--ai--jade.vercel.app-22C55E?style=for-the-badge&logo=vercel&logoColor=052E16" alt="App en Vivo en Vercel" />
  </a>
</p>

<p>
  <a href="#-características-principales">Características</a> •
  <a href="#-capturas-de-pantalla">Capturas</a> •
  <a href="#-flujo-de-análisis-e-ia">Flujo IA</a> •
  <a href="#-estructura-del-proyecto">Estructura</a> •
  <a href="#-instalación-local">Instalación</a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=000" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Gemini_Vision-Multimodal-16A34A?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini Vision" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
</p>
<p>
  <img src="https://img.shields.io/badge/PWA-Instalable_Móvil-0F1F1B?style=flat-square" alt="PWA Instalable" />
  <img src="https://img.shields.io/badge/Tests-3%2F3_Passing-10B981?style=flat-square" alt="Tests Passing" />
  <img src="https://img.shields.io/badge/UI-Light_%26_Dark_Mode-22C55E?style=flat-square" alt="Light and Dark Mode" />
</p>

</div>

---

## ✨ Características Principales

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏷️ Escáner de Etiquetas Súper</h3>
      <p>Analiza tablas nutricionales y listas de ingredientes con <strong>Gemini Vision</strong>, devolviendo <strong>Fit Score (<code>0–100</code>)</strong>, semáforo (<em>Apto / Moderar / Evitar</em>), alertas de azúcares ocultos y ajuste humano de <strong>porciones, unidades (<code>- / +</code>) o gramos (<code>g/ml</code>)</strong>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🍽️ Escáner de Plato / Comida</h3>
      <p>Toma foto a cualquier comida servida y recibe estimación de calorías, proteínas, carbs y grasas con desglose de <strong>alimentos detectados</strong>, tamaños (<em>Pequeño / Normal / Grande</em>) y <strong>nota opcional</strong> para contexto (ej. <em>"son 3 huevos"</em>, <em>"sin aceite"</em>).</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🥗 SmartPantry (Nevera → Recetas Fit)</h3>
      <p>Identifica alimentos frescos directamente desde una foto de tu nevera o mesa y genera <strong>3 recetas Fit</strong> con tiempo de preparación, ingredientes, pasos y macros exactos.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📊 Progreso 7 Días, Comidas &amp; Comparador</h3>
      <p>Anillo de calorías con <strong>restante del día</strong>, macros diarios (<strong>Proteína, Carbs, Grasas</strong>), lista de <strong>Comidas de hoy</strong> (con opción de quitar), <strong>gráfico de últimos 7 días + racha 🔥</strong>, <strong>Agua (<code>±250 ml</code>)</strong>, comparador 2 productos y tema <strong>Oscuro / Claro</strong>.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>🎯 Perfil Fit &amp; Calculadora de Metas</h3>
      <p>Personaliza tu nombre, objetivo (<em>Definición, Volumen, Mantenimiento, Salud</em>), metas de calorías y proteína con calculadora <strong>Mifflin-St Jeor</strong>, restricciones plegables y alergias personalizadas.</p>
    </td>
  </tr>
</table>

---

## 📸 Capturas de Pantalla

<p align="center">
  <strong>💻 Vista Escritorio (2 Columnas)</strong><br />
  <img src="docs/screenshots/01-desktop-dashboard.jpg" alt="Vista Escritorio NutriLens-AI" width="92%" />
</p>

<table>
  <tr>
    <td width="25%" align="center">
      <strong>📷 Escáner Móvil</strong><br />
      <img src="docs/screenshots/02-mobile-scanner.jpg" alt="Escáner Móvil" />
    </td>
    <td width="25%" align="center">
      <strong>📈 Tu Progreso &amp; Agua</strong><br />
      <img src="docs/screenshots/03-mobile-progress.png" alt="Progreso y Agua Móvil" />
    </td>
    <td width="25%" align="center">
      <strong>⚖️ Historial &amp; Comparar</strong><br />
      <img src="docs/screenshots/04-mobile-history.png" alt="Historial Móvil" />
    </td>
    <td width="25%" align="center">
      <strong>⚙️ Perfil &amp; Dietas Fit</strong><br />
      <img src="docs/screenshots/05-mobile-profile.png" alt="Perfil Fit Móvil" />
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <strong>🥤 Escaneo Real con Gemini Vision (Coca-Cola)</strong><br />
      <img src="docs/screenshots/06-coca-cola-scan.jpg" alt="Escaneo Real Coca-Cola" width="55%" />
    </td>
    <td colspan="2" align="center">
      <strong>🛡️ Alertas de Ingredientes &amp; Coach Fit</strong><br />
      <img src="docs/screenshots/07-coca-cola-detail.png" alt="Detalle y Alertas Coca-Cola" width="55%" />
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <strong>🥤 Escaneo Real en Escritorio (Coca-Cola)</strong><br />
      <img src="docs/screenshots/08-desktop-coca-cola.jpg" alt="Escaneo Real Coca-Cola Escritorio" />
    </td>
    <td colspan="2" align="center">
      <strong>🛡️ Modal Detalle &amp; Alertas (Escritorio)</strong><br />
      <img src="docs/screenshots/09-desktop-detail.jpg" alt="Modal Detalle Coca-Cola Escritorio" />
    </td>
  </tr>
</table>

---

## 🔄 Flujo de Análisis e IA

```mermaid
flowchart LR
    A["📷 Cámara / Galería + Nota opcional"] --> B["🗜️ Compresión Canvas (<1200px)"]
    B --> C["⚙️ POST /api/analyze"]
    C --> D["🧠 Gemini Vision (Fallback automático 503/429)"]
    D --> E["✅ Veredicto Fit + Macros + Recetas"]
    E --> F["📊 Progreso Diario & Historial Local"]

    style A fill:#dcfce7,stroke:#16a34a,color:#052e16
    style B fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style C fill:#f1f5f9,stroke:#64748b,color:#0f172a
    style D fill:#dcfce7,stroke:#22c55e,color:#052e16
    style E fill:#fef3c7,stroke:#d97706,color:#92400e
    style F fill:#e0e7ff,stroke:#4f46e5,color:#312e81
```

---

## 🧱 Estructura del Proyecto

<details>
<summary><strong>📁 Ver estructura completa del repositorio</strong></summary>

```text
nutrilens-ai/
├── public/
│   ├── icon.svg                      # Ícono PWA vectorial (doble hoja + visor)
│   └── sw.js                         # Service Worker para instalación PWA
├── src/
│   ├── app/
│   │   ├── api/analyze/route.ts      # Endpoint de análisis multimodal y ejemplos
│   │   ├── api/health/route.ts       # Estado de disponibilidad de Gemini Vision
│   │   ├── globals.css               # Temas Oscuro (#06100E) y Claro (#F3F7F5)
│   │   ├── layout.tsx                # Metadatos PWA, Viewport y Google Fonts
│   │   └── manifest.ts               # Manifiesto Web (/manifest.webmanifest)
│   ├── components/
│   │   └── NutriLensApp.tsx          # Interfaz responsive, cámara, comparador y modales
│   └── lib/
│       ├── fit-calc.ts               # Calculadora Mifflin-St Jeor y comparador Fit
│       ├── gemini-vision.ts          # Cliente Gemini Vision IPv4 con fallback multi-modelo
│       ├── sample-scans.ts           # Ejemplos interactivos 1-clic
│       └── types.ts                  # Contratos TypeScript
└── tests/
    └── fit-calc.test.ts              # Pruebas unitarias con node:test
```

</details>

---

## 🚀 Instalación Local

```powershell
# 1. Clonar repositorio
git clone https://github.com/HancelE93/nutrilens-ai.git
cd nutrilens-ai

# 2. Instalar dependencias
npm install

# 3. (Opcional) Configurar Gemini Vision real
copy .env.example .env.local
# Agrega GEMINI_API_KEY=tu_clave_de_google_ai_studio

# 4. Levantar servidor local (http://localhost:3000)
npm run dev
```

### 🧪 Pruebas y Verificación

```powershell
npm test        # 3/3 pruebas unitarias aprobadas (node:test)
npm run typecheck
npm run build
```

> [!NOTE]
> Los valores nutricionales, puntajes Fit y recetas son estimaciones orientativas generadas con IA y no sustituyen asesoría médica ni nutricional profesional.
