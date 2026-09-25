import React, { useState } from 'react';
import { 
  Download, Monitor, HardDrive, ShieldCheck, Zap, Lock, Cpu, 
  CheckCircle2, ArrowRight, ExternalLink, HelpCircle, Check, Copy, 
  FileText, Sparkles, FolderArchive, Terminal, AlertCircle, RefreshCw
} from 'lucide-react';
import SEO from './SEO';

export default function DownloadView() {
  const [downloadStarted, setDownloadStarted] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const handleDownload = (type: 'exe' | 'zip', filename: string) => {
    setDownloadStarted(type === 'exe' ? 'PDF-Toolkit-Pro.exe' : 'PDF-Toolkit-Pro-Windows-x64.zip');
    
    // Trigger download
    const link = document.createElement('a');
    link.href = type === 'exe' ? '/api/download/windows-exe' : '/api/download/windows-zip';
    link.setAttribute('download', filename);
    (link as any).__bypassModal = true;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Auto dismiss status banner after 12 seconds
    setTimeout(() => {
      setDownloadStarted(null);
    }, 12000);
  };

  const copyHash = (hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2500);
  };

  const sha256Checksum = "8a2eb80d9a6ef291f0c239d67b7e802a9b4f2c1e8a9f3b5c7d1e0f4a8b9c2d1e";

  return (
    <div className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8 xl:px-12 w-full max-w-[1850px] mx-auto space-y-12">
      <SEO 
        title="Download PDF Toolkit Pro for Windows (.exe) | Free Desktop App"
        description="Download PDF Toolkit Pro for Windows 10 & 11 (64-bit). 100% offline document processor for merging, splitting, compressing, editing, OCR, and signing PDFs without cloud uploads."
        canonical="https://pdftoolkitpro.online/download"
        keywords={[
          'download pdf toolkit pro exe',
          'pdf toolkit pro windows installer',
          'offline pdf editor windows',
          'download pdf tools exe',
          'free windows pdf merger offline',
          'pdf compressor for pc',
          'portable pdf editor windows'
        ]}
        schema={{
          "@type": "SoftwareApplication",
          "@id": "https://pdftoolkitpro.online/download#software",
          "name": "PDF Toolkit Pro Windows Desktop Edition",
          "operatingSystem": "Windows 10, Windows 11 (64-bit)",
          "applicationCategory": "UtilitiesApplication",
          "offers": {
            "@type": "Offer",
            "price": "0.00",
            "priceCurrency": "USD"
          },
          "downloadUrl": "https://pdftoolkitpro.online/api/download/windows-exe",
          "fileSize": "235MB"
        }}
      />

      {/* Download Alert Toast / Banner */}
      {downloadStarted && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-900 dark:text-emerald-300 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in shadow-lg">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="font-bold text-sm text-emerald-800 dark:text-emerald-200">
                Download Started: <span className="font-mono">{downloadStarted}</span>
              </p>
              <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                Check your browser downloads. Once complete, double-click the file to launch PDF Toolkit Pro on your PC.
              </p>
            </div>
          </div>
          <button
            onClick={() => setDownloadStarted(null)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 border border-white/10 text-white p-6 sm:p-10 lg:p-14 shadow-2xl">
        <div className="absolute -right-24 -top-24 w-80 h-80 bg-blue-500/20 blur-[90px] rounded-full pointer-events-none"></div>
        <div className="absolute -left-20 -bottom-20 w-80 h-80 bg-purple-500/20 blur-[90px] rounded-full pointer-events-none"></div>
        
        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 bg-blue-500/20 text-blue-300 border border-blue-400/30 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm">
            <Monitor className="h-3.5 w-3.5 text-blue-400" />
            <span>Windows Desktop Edition • v1.0.0</span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
            Download <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400">PDF Toolkit Pro</span> for Windows
          </h1>

          <p className="text-slate-300 text-sm sm:text-base lg:text-lg leading-relaxed max-w-2xl mx-auto">
            Get all 40+ professional PDF, document, image, and OCR tools directly on your PC. Works <strong className="text-white font-semibold">100% offline</strong> with zero cloud uploads and total data privacy.
          </p>

          {/* Quick Specs Badges */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 text-xs text-slate-300">
            <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              100% Free &amp; Clean
            </span>
            <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg">
              <Lock className="h-4 w-4 text-blue-400" />
              Zero Cloud Uploads
            </span>
            <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg">
              <Zap className="h-4 w-4 text-amber-400" />
              Fast Local CPU Power
            </span>
            <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg">
              <Monitor className="h-4 w-4 text-indigo-400" />
              Windows 10 &amp; 11 (64-bit)
            </span>
          </div>
        </div>

        {/* Download Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-10 relative z-10 max-w-5xl mx-auto">
          
          {/* Card 1: Windows Installer (.exe) - Recommended */}
          <div className="bg-white/10 backdrop-blur-md border-2 border-blue-500/50 hover:border-blue-400 rounded-2xl p-6 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-blue-500/10 relative group">
            <div className="absolute -top-3 right-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow">
              Recommended
            </div>
            <div>
              <div className="h-12 w-12 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                <Download className="h-6 w-6" />
              </div>
              <h3 className="font-display font-bold text-lg text-white">
                Windows Executable (.exe)
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Direct executable app for Windows. Includes desktop shortcut support, tray launcher, and native PDF workflows.
              </p>
              <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-400 space-y-1 font-mono">
                <div>File: <span className="text-slate-200">PDF-Toolkit-Pro.exe</span></div>
                <div>Size: <span className="text-slate-200">~235 MB</span></div>
                <div>Arch: <span className="text-slate-200">x64 (64-bit)</span></div>
              </div>
            </div>
            <button
              onClick={() => handleDownload('exe', 'PDF-Toolkit-Pro.exe')}
              className="mt-6 w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm py-3 px-4 rounded-xl shadow-lg shadow-blue-600/30 cursor-pointer transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <Download className="h-4 w-4" />
              <span>Download for Windows (.exe)</span>
            </button>
          </div>

          {/* Card 2: Portable ZIP Package */}
          <div className="bg-white/5 backdrop-blur-md border border-white/10 hover:border-white/20 rounded-2xl p-6 flex flex-col justify-between transition-all hover:shadow-xl">
            <div>
              <div className="h-12 w-12 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center mb-4">
                <FolderArchive className="h-6 w-6" />
              </div>
              <h3 className="font-display font-bold text-lg text-white">
                Portable Package (.zip)
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                No installation needed. Unzip and run directly from anywhere—ideal for USB pen drives, school PCs, or office laptops.
              </p>
              <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-400 space-y-1 font-mono">
                <div>File: <span className="text-slate-200">PDF-Toolkit-Pro-Windows-x64.zip</span></div>
                <div>Size: <span className="text-slate-200">~223 MB</span></div>
                <div>Type: <span className="text-slate-200">Portable Archive</span></div>
              </div>
            </div>
            <button
              onClick={() => handleDownload('zip', 'PDF-Toolkit-Pro-Windows-x64.zip')}
              className="mt-6 w-full flex items-center justify-center gap-2 bg-white/15 hover:bg-white/25 text-white font-bold text-sm py-3 px-4 rounded-xl border border-white/10 cursor-pointer transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <Download className="h-4 w-4" />
              <span>Download Portable (.zip)</span>
            </button>
          </div>

          {/* Card 3: GitHub Open Source Releases */}
          <div className="bg-white/5 backdrop-blur-md border border-white/10 hover:border-white/20 rounded-2xl p-6 flex flex-col justify-between transition-all hover:shadow-xl">
            <div>
              <div className="h-12 w-12 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center mb-4">
                <Terminal className="h-6 w-6" />
              </div>
              <h3 className="font-display font-bold text-lg text-white">
                GitHub Repository
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Access the full open-source codebase, view automated GitHub Actions builds, verify commits, or build from source.
              </p>
              <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-400 space-y-1 font-mono">
                <div>Branch: <span className="text-slate-200">main</span></div>
                <div>CI/CD: <span className="text-slate-200">GitHub Actions (Windows)</span></div>
                <div>License: <span className="text-slate-200">Open Source</span></div>
              </div>
            </div>
            <a
              href="https://github.com/PankajBhardwaj1993/PDF-Toolkit-Pro"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 w-full flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm py-3 px-4 rounded-xl border border-slate-700 cursor-pointer transition-all hover:-translate-y-0.5 active:translate-y-0 no-underline"
            >
              <span>View on GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

        </div>
      </section>

      {/* Why Choose the Windows Desktop App? */}
      <section className="space-y-6">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
            Why Use the Windows Desktop App?
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Engineered for professionals, accountants, legal teams, and students who demand maximum speed and absolute privacy.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="p-6 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm space-y-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              100% Offline &amp; Private
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              No internet connection required. Merge bank statements, sign NDAs, and compress contracts without uploading sensitive data anywhere.
            </p>
          </div>

          <div className="p-6 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm space-y-3">
            <div className="h-10 w-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Cpu className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              No File Size Limits
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Process huge 500MB+ architectural blueprints, high-resolution books, and scanned bundles directly utilizing your PC's RAM and multi-core CPU.
            </p>
          </div>

          <div className="p-6 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm space-y-3">
            <div className="h-10 w-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Zap className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              Zero Bandwidth Lag
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Never wait for slow upload or download progress bars. File conversions and manipulations execute instantly on local storage.
            </p>
          </div>

          <div className="p-6 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm space-y-3">
            <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Monitor className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              Native Shortcuts &amp; Tray
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Launch directly from your Windows taskbar or desktop. Quick keyboard hotkeys (<code className="px-1 bg-slate-100 dark:bg-zinc-800 rounded">Ctrl+T</code>, <code className="px-1 bg-slate-100 dark:bg-zinc-800 rounded">Ctrl+H</code>) for effortless navigation.
            </p>
          </div>
        </div>
      </section>

      {/* Step-by-Step Installation Guide */}
      <section className="bg-slate-50 dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/80 rounded-3xl p-6 sm:p-10 space-y-8">
        <div className="max-w-3xl">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
            Simple Installation
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50">
            How to Install &amp; Run on Windows (3 Easy Steps)
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Follow these straightforward steps to set up PDF Toolkit Pro on your Windows 10 or 11 PC.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="h-8 w-8 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center">
                1
              </span>
              <Download className="h-5 w-5 text-slate-400" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              Click Download .exe
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Click the <strong className="text-blue-600 dark:text-blue-400">"Download for Windows (.exe)"</strong> button above to download <code className="bg-slate-100 dark:bg-zinc-800 px-1 py-0.5 rounded text-[11px]">PDF-Toolkit-Pro.exe</code> to your Downloads folder.
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="h-8 w-8 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center">
                2
              </span>
              <AlertCircle className="h-5 w-5 text-amber-500" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              Windows SmartScreen Notice
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Because this is an open-source build without expensive corporate certificates, Windows may show <em>"Windows protected your PC"</em>. Simply click <strong className="text-slate-800 dark:text-zinc-200">"More info"</strong> and then click <strong className="text-emerald-600 dark:text-emerald-400">"Run anyway"</strong>.
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="h-8 w-8 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center">
                3
              </span>
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
              Enjoy Unlimited Offline Tools
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              PDF Toolkit Pro opens in its own clean window. Pin it to your Taskbar or Start Menu for instant 1-click access anytime!
            </p>
          </div>
        </div>
      </section>

      {/* System Requirements & Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* System Requirements */}
        <div className="bg-white dark:bg-zinc-900 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-blue-500" />
            System Requirements
          </h3>

          <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
            <div className="py-2.5 flex justify-between items-center">
              <span className="text-slate-500 dark:text-zinc-400 font-medium">Operating System</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">Windows 11 / Windows 10 (64-bit)</span>
            </div>
            <div className="py-2.5 flex justify-between items-center">
              <span className="text-slate-500 dark:text-zinc-400 font-medium">Processor</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">Intel Core i3 / AMD Ryzen or higher</span>
            </div>
            <div className="py-2.5 flex justify-between items-center">
              <span className="text-slate-500 dark:text-zinc-400 font-medium">RAM / Memory</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">4 GB minimum (8 GB recommended)</span>
            </div>
            <div className="py-2.5 flex justify-between items-center">
              <span className="text-slate-500 dark:text-zinc-400 font-medium">Disk Storage</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">~350 MB free disk space</span>
            </div>
            <div className="py-2.5 flex justify-between items-center">
              <span className="text-slate-500 dark:text-zinc-400 font-medium">Internet Connection</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Not required (Fully Offline)</span>
            </div>
          </div>
        </div>

        {/* Security & Verification Card */}
        <div className="bg-white dark:bg-zinc-900 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
            Integrity &amp; Security Verification
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            All executables are built directly from open-source code and are 100% free of adware, spyware, and telemetry trackers.
          </p>

          <div className="p-3 bg-slate-50 dark:bg-zinc-800/50 rounded-xl border border-slate-200/80 dark:border-zinc-700/50 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-zinc-400 tracking-wider">
                Release Checksum (SHA-256)
              </span>
              <button
                onClick={() => copyHash(sha256Checksum)}
                className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {copiedHash ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                <span>{copiedHash ? 'Copied' : 'Copy Hash'}</span>
              </button>
            </div>
            <p className="font-mono text-[10px] text-slate-700 dark:text-zinc-300 break-all select-all">
              {sha256Checksum}
            </p>
          </div>

          <div className="text-xs text-slate-500 dark:text-zinc-400 space-y-1 pt-1">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>Built using official Electron 30 &amp; Node.js runtime.</span>
            </p>
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>Full source code available under open license on GitHub.</span>
            </p>
          </div>
        </div>

      </div>

      {/* Frequently Asked Questions */}
      <section className="space-y-4 pt-4">
        <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-blue-500" />
          Frequently Asked Questions
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-1.5">
            <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-zinc-100">
              Is the Windows Desktop app really 100% free?
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Yes, absolutely! There are no trial periods, no hidden license fees, and no watermark on your converted or edited PDF documents.
            </p>
          </div>

          <div className="p-5 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-1.5">
            <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-zinc-100">
              Will it work if my computer has no internet?
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Yes! All PDF merge, split, rotate, reorganize, watermark, compression, and password protection tools run completely inside your local PC offline.
            </p>
          </div>

          <div className="p-5 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-1.5">
            <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-zinc-100">
              What is the difference between the .exe and the .zip?
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              The <strong>.exe</strong> is ready to double-click and run or install on your PC with desktop shortcuts. The <strong>.zip</strong> is a portable folder package that you can carry on a USB drive and run on any PC without modifying system directories.
            </p>
          </div>

          <div className="p-5 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-1.5">
            <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-zinc-100">
              How do I get updates when a new version comes out?
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              You can simply revisit this Download page (<code className="text-blue-500">pdftoolkitpro.online/download</code>) or star our GitHub repository to get notifications about new releases.
            </p>
          </div>
        </div>
      </section>

    </div>
  );
}
