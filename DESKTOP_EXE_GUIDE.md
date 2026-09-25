# PDF Toolkit Pro - Windows Desktop Application (.exe) Guide

Aapki PDF Toolkit Pro website ab ek poori tarah functional **Windows Desktop Application (`.exe`)** ke liye taiyaar hai!

---

## 🎯 1. GitHub Actions se Automatic `.exe` Download karein (Sabse Aasan)

Aapke repository me **GitHub Actions Workflow** configure kar diya gaya hai:

1. Jaise hi aap code GitHub par push karenge ya GitHub repo par jayenge:
   - **Repository:** `https://github.com/PankajBhardwaj1993/PDF-Toolkit-Pro`
2. GitHub par **"Actions"** tab me jayein.
3. Wahan **"Build Windows Desktop App (.exe)"** workflow automatic chalega (ya aap manually "Run workflow" par click kar sakte hain).
4. Build complete hone ke baad **Artifacts** section se **`PDF-Toolkit-Pro-Windows-EXE.zip`** download kar lijiye.
5. Is zip file me aapko dono milenge:
   - **`PDF-Toolkit-Pro Setup 1.0.0.exe`** (Standard Windows Installer with Desktop Shortcut & Start Menu icon)
   - **`PDF-Toolkit-Pro-Portable-1.0.0.exe`** (Direct Double-Click Portable version, install karne ki bhi zaroorat nahi)

---

## 💻 2. Apne Windows PC par Local Build kaise karein

Agar aap apne Windows computer par hi `.exe` file generate karna chahte hain:

### Step 1: Repository clone karein ya project folder kholein
```bash
git clone https://github.com/PankajBhardwaj1993/PDF-Toolkit-Pro.git
cd PDF-Toolkit-Pro
```

### Step 2: Dependencies install karein
```bash
npm install
```

### Step 3: Desktop App chala kar check karein
```bash
npm run electron:start
```
*Yeh direct aapke PC par ek native Windows window kholega.*

### Step 4: `.exe` Installer file create karein
```bash
npm run dist:win
```
Build khatam hone ke baad **`release/`** folder me aapko mil jayega:
- `release/PDF-Toolkit-Pro Setup 1.0.0.exe`
- `release/PDF-Toolkit-Pro-Portable-1.0.0.exe`

---

## 🚀 Desktop App ke Features:
- **100% Offline PDF Tools:** Merge, Split, Compress, Watermark, Reorganize, Rotate, Sign, Password Protect, Unlock sab kuch bina internet ke local PC par chalta hai.
- **Native Menus & Shortcuts:** Ctrl+H (Home), Ctrl+T (Tools), Ctrl+R (Reload), Fullscreen, Zoom sab support karta hai.
- **Auto-Port Detection:** Local port collision nahi hota, background Express server automatically clean connect hota hai.
- **Desktop Shortcut & Icon:** High-resolution icon ke saath Windows Start Menu aur Desktop par shortcut banata hai.
