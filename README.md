<div align="center">

<br />

# NutriLens AI
### Escáner Fit de Etiquetas Nutricionales y SmartPantry con Gemini Vision

Aplicación **Mobile-First / Web** para personas fitness y conscientes de su salud: escanea con cámara o foto **etiquetas de supermercado** (para recibir un Fit Score `0–100`, semáforo y alertas de ingredientes ocultos) o **ingredientes de tu nevera** (para generar recetas Fit con macros exactos).

<p>
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=000" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Gemini_Vision-2.0_Flash-10B981?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini Vision" />
</p>

</div>

---

## ✨ Funcionalidades

* **Perfil Fit Personalizable:** Elige objetivo (*Definición, Volumen Limpio, Mantenimiento, Salud General*) y restricciones (*Bajo en Azúcar, Alto en Proteína, Sin Gluten, Sin Lactosa, Bajo en Sodio, Vegano*).
* **Escáner de Etiquetas (Semáforo 0–100):** Detecta azúcares añadidos, harinas refinadas, grasas hidrogenadas y compatibilidad con tu perfil.
* **SmartPantry (Nevera → Recetas Fit):** Reconoce alimentos frescos de una foto y propone recetas con calorías, proteína, carbohidratos y grasas.
* **Tracker Diario de Macros:** Suma alimentos o recetas escaneadas a tu barra diaria de calorías y proteína objetivo.
* **Modo Dual (Live + Demo):** Con `GEMINI_API_KEY` analiza fotos reales vía Gemini Vision; sin clave funciona al instante con ejemplos interactivos.

---

## 🚀 Instalación Local

```powershell
npm install
copy .env.example .env.local   # Opcional: agrega GEMINI_API_KEY para visión real
npm run dev
```

Abre `http://localhost:3000`.
