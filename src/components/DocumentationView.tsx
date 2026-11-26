import SEO from './SEO';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, ShieldCheck, Cpu, FileText, Image as ImageIcon,
  Sparkles, HelpCircle, Keyboard, ArrowRight, Lock, Layers, CheckCircle2
} from 'lucide-react';

export default function DocumentationView() {
  const navigate = useNavigate();

  const quickWorkflows = [
    {
      title: 'Combine Certificates or Contracts into One PDF',
      steps: 'Open Image to PDF if you have phone photos, then use Merge PDF to drag files into order, Add Page Numbers if needed, and finish with Compress PDF.',
      toolId: 'merge_pdf',
      toolLabel: 'Open Merge PDF',
    },
    {
      title: 'Shrink Large Scanned PDFs Under 1 MB or 500 KB',
      steps: 'Remove blank pages with Delete PDF Pages first, then run Compress PDF using Balanced or High compression depending on whether text clarity or file weight is stricter.',
      toolId: 'compress_pdf',
      toolLabel: 'Open Compress PDF',
    },
    {
      title: 'Sign Forms Without Printing or Scanning',
      steps: 'Create a transparent signature in Draw Signature, open Sign PDF to place it onto any line, and export a flattened copy so the signature cannot be moved.',
      toolId: 'sign_pdf',
      toolLabel: 'Open Sign PDF',
    },
    {
      title: 'Extract Editable Text & Tables from Scans',
      steps: 'Upload a scanned receipt, textbook page, or screenshot into AI Document OCR or AI Table Extractor to copy clean structured text or CSV spreadsheets.',
      toolId: 'pdf_ocr',
      toolLabel: 'Open OCR Scanner',
    },
  ];

  const formatRows = [
    {
      category: 'PDF & Print Standards',
      formats: 'PDF 1.0–2.0 (ISO 32000), PDF/A compatible viewing',
      tools: 'Edit, Merge, Split, Rotate, Delete, Extract, Page Numbers, Watermark, Metadata, Protect, Unlock',
    },
    {
      category: 'Office & Documents',
      formats: 'DOCX, XLSX, PPTX, HTML, TXT, CSV, JSON',
      tools: 'PDF to Word, Word to PDF, PDF to Excel, PowerPoint to PDF, HTML to PDF',
    },
    {
      category: 'Standard & Modern Images',
      formats: 'JPG, JPEG, PNG, WebP, GIF, BMP, TIFF, SVG, HEIC/HEIF',
      tools: 'Compress Image, Resize Image, Crop Image, Convert Image, Passport Photo Maker, JPG to PDF',
    },
    {
      category: 'Camera RAW & Video',
      formats: 'DNG, CR2, CR3, NEF, ARW, RAF, ORF, RW2 + MP3/WAV/M4A audio → MP4',
      tools: 'Image to Video (MP4 with music & motion), Image Converter',
    },
  ];

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8">
      <SEO
        title="Documentation & User Guide | PDF Toolkit Pro"
        description="Official user guide, supported file formats, client-side vs. server processing transparency, and workflow tips for PDF Toolkit Pro."
        canonical="https://pdftoolkitpro.online/docs"
        keywords={['PDF Toolkit Pro documentation', 'PDF user guide', 'supported PDF formats', 'browser PDF processing']}
      />

      <div className="max-w-5xl mx-auto space-y-12">
        {/* Header */}
        <div className="space-y-3 border-b border-slate-200 dark:border-zinc-800 pb-8">
          <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 font-bold text-xs uppercase tracking-wider px-3 py-1 rounded-full">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Official User Guide &amp; Reference</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-zinc-50 tracking-tight">
            PDF Toolkit Pro Documentation
          </h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-zinc-400 leading-relaxed max-w-3xl">
            Everything you need to know about how our tools work, which operations run locally in your browser versus transiently on encrypted endpoints, supported file formats, and practical tips for clean exports.
          </p>
        </div>

        {/* Architecture Transparency: Browser vs Transient Server */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            1. How File Processing Works (Transparency Matrix)
          </h2>
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            PDF Toolkit Pro is designed to keep document handling as private as possible. Here is the exact breakdown of where each category of tool executes:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-zinc-950 p-6 rounded-2xl border border-emerald-500/30 shadow-sm space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                  <Cpu className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-zinc-100 text-base">
                  100% Client-Side Browser Tools
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                Executed directly in your device RAM via JavaScript, HTML5 Canvas, and WebAssembly. Your files never leave your computer or phone:
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                <li className="flex items-start gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" /><span>Merge PDF, Split PDF, Rotate PDF, Delete &amp; Extract Pages</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" /><span>Sign PDF, Draw Signature, Page Numbers, Watermark &amp; Metadata</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" /><span>Compress Image, Resize, Crop, Convert Image, Passport Photo &amp; Image-to-Video</span></li>
              </ul>
            </div>

            <div className="bg-white dark:bg-zinc-950 p-6 rounded-2xl border border-blue-500/30 shadow-sm space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-zinc-100 text-base">
                  Encrypted Ephemeral Server &amp; AI Tools
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                Advanced tools that require server-side codecs or AI inference send payloads over HTTPS, process them in ephemeral memory, and purge them immediately after returning your result:
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                <li className="flex items-start gap-2"><Lock className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" /><span>AI Document OCR, AI Summarizer, AI Translator &amp; Table Extractor</span></li>
                <li className="flex items-start gap-2"><Lock className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" /><span>Heavy PDF Password Encryption/Decryption &amp; Ghostscript-grade PDF Compression</span></li>
                <li className="flex items-start gap-2"><Lock className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" /><span>PDF-to-Word / Office format conversion and Text-to-Speech synthesis</span></li>
              </ul>
            </div>
          </div>
        </section>

        {/* Step-by-Step Common Workflows */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            2. Recommended Document Workflows
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {quickWorkflows.map((wf) => (
              <div
                key={wf.toolId}
                className="bg-white dark:bg-zinc-950 rounded-2xl border border-slate-200 dark:border-zinc-800 p-6 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <h3 className="font-bold text-base text-slate-900 dark:text-zinc-100">{wf.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {wf.steps}
                  </p>
                </div>
                <button
                  onClick={() => navigate(`/tools/${wf.toolId}`)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer self-start"
                >
                  <span>{wf.toolLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Supported Formats Table */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            3. Supported File Formats &amp; Standards
          </h2>
          <div className="overflow-x-auto bg-white dark:bg-zinc-950 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead className="bg-slate-50 dark:bg-zinc-900/70 border-b border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200">
                <tr>
                  <th className="p-4 font-bold">Category</th>
                  <th className="p-4 font-bold">Supported Formats</th>
                  <th className="p-4 font-bold">Available Utilities</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 text-slate-600 dark:text-zinc-300">
                {formatRows.map((row) => (
                  <tr key={row.category}>
                    <td className="p-4 font-semibold text-slate-900 dark:text-zinc-100 whitespace-nowrap">{row.category}</td>
                    <td className="p-4 font-mono text-xs">{row.formats}</td>
                    <td className="p-4">{row.tools}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Keyboard Shortcuts & Troubleshooting */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-950 rounded-2xl border border-slate-200 dark:border-zinc-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Keyboard className="h-5 w-5 text-purple-500" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">Keyboard Shortcuts &amp; Tips</h2>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
              <li><kbd className="px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 rounded font-mono text-xs font-bold">Ctrl + K</kbd> / <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 rounded font-mono text-xs font-bold">Cmd + K</kbd> — Jump to global tool search from any page.</li>
              <li><kbd className="px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 rounded font-mono text-xs font-bold">Esc</kbd> — Close open modals and overlays immediately.</li>
              <li><strong>Star Favorites:</strong> Click the star icon on any tool card to pin your daily utilities to the top of your workspace.</li>
            </ul>
          </div>

          <div className="bg-white dark:bg-zinc-950 rounded-2xl border border-slate-200 dark:border-zinc-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-amber-500" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">Common Troubleshooting</h2>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
              <li><strong>File won&apos;t merge or split?</strong> Ensure it isn&apos;t password-locked first. If you own the password, run <button onClick={() => navigate('/tools/unlock_pdf')} className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer">Unlock PDF</button> beforehand.</li>
              <li><strong>PDF compression savings are small?</strong> Text-only PDFs are already compact; scanned image PDFs see the largest size reductions (up to 80%).</li>
              <li><strong>Need human help?</strong> Contact us at <a href="mailto:support@pdftoolkitpro.online" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">support@pdftoolkitpro.online</a> or visit <button onClick={() => navigate('/contact')} className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer">Contact Support</button>.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
