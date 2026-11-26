import React, { useState, useEffect, Suspense } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';

import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import SEO from './components/SEO';
import Breadcrumbs from './components/Breadcrumbs';
import ErrorBoundary from './components/ErrorBoundary';
import PageSkeleton from './components/PageSkeleton';
import CookieConsent from './components/CookieConsent';

import ToolGrid from './components/ToolGrid';
import ToolActiveView from './components/ToolActiveView';
import ConverterView from './components/ConverterView';
import lazyWithRetry from './utils/lazyWithRetry';
const BlogView = lazyWithRetry(() => import('./components/BlogView'));
const DashboardView = lazyWithRetry(() => import('./components/DashboardView'));
const DonationView = lazyWithRetry(() => import('./components/DonationView'));
const ContactView = lazyWithRetry(() => import('./components/ContactView'));
const DocumentationView = lazyWithRetry(() => import('./components/DocumentationView'));
const AdminView = lazyWithRetry(() => import('./components/AdminView'));
const InfoPagesView = lazyWithRetry(() => import('./components/InfoPagesView'));
const NotFoundView = lazyWithRetry(() => import('./components/NotFoundView'));

import { allToolsList, findToolByIdOrAlias } from './data/tools';
import { getToolSeoContent, generateToolSchema } from './data/seo';
import { initialBlogPosts } from './data/blogData';
import { User } from './types';
import { 
  ShieldAlert, ShieldCheck, Eye, EyeOff, Laptop, Sparkles, HelpCircle, Zap, 
  FileText, ArrowRight, CheckCircle, Download, Share2, Copy, QrCode as QrIcon, X,
  BookOpen, Clock, Lock, Briefcase, GraduationCap, Building2, Scale
} from 'lucide-react';
import QRCode from 'qrcode';

const CONVERTER_TOOL_IDS = [
  'pdf_to_word', 'pdf_to_excel', 'pdf_to_powerpoint', 'pdf_to_image', 'pdf_to_jpg', 'pdf_to_text', 'pdf_to_html',
  'word_to_pdf', 'word_to_image', 'word_to_text', 'word_to_html',
  'excel_to_pdf', 'excel_to_data',
  'powerpoint_to_pdf', 'powerpoint_to_images',
  'image_to_pdf', 'jpg_to_pdf', 'image_to_image',
  'text_to_pdf', 'text_to_word', 'text_to_html',
  'html_to_pdf', 'html_to_word', 'html_to_image',
  'data_to_excel', 'data_to_word', 'data_to_powerpoint', 'data_to_image', 'data_to_data',
  'converter'
];

const isConverterTool = (id: string | null) => {
  if (!id) return false;
  const normalized = id.toLowerCase().replace(/-/g, '_');
  return CONVERTER_TOOL_IDS.includes(normalized) || CONVERTER_TOOL_IDS.includes(id);
};

function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathSegments = location.pathname.split('/').filter(Boolean);
  let activeTab = 'tools';
  let selectedToolId = null;
  let is404 = false;

  const VALID_TABS = [
    'tools',
    'dashboard',
    'converter',
    'donation',
    'pricing',
    'blog',
    'tickets',
    'support',
    'support-tickets',
    'contact',
    'about',
    'privacy',
    'cookies',
    'cookie-policy',
    'terms',
    'disclaimer',
    'docs',
    'admin'
  ];

  if (pathSegments.length > 0) {
    if (pathSegments[0] === 'tools') {
      if (pathSegments[1]) {
        const routeId = pathSegments[1].toLowerCase();
        const matchedTool = findToolByIdOrAlias(routeId);
        if (matchedTool) {
          selectedToolId = matchedTool.id;
          activeTab = 'tools';
          is404 = false;
        } else {
          is404 = true;
        }
        if (pathSegments.length > 2) {
          is404 = true;
        }
      } else {
        // Direct /tools or /tools/ URL requested - load All Tools catalog
        activeTab = 'tools';
        selectedToolId = null;
        is404 = false;
      }
    } else if (VALID_TABS.includes(pathSegments[0])) {
      activeTab = pathSegments[0];
      if (pathSegments[0] === 'blog') {
        if (pathSegments.length > 2) {
          is404 = true;
        }
      } else {
        if (pathSegments.length > 1) {
          is404 = true;
        }
      }
    } else {
      // Check if root path matches any tool slug or id directly (e.g. /merge-pdf, /jpg-to-pdf, /pdf-ocr)
      const routeId = pathSegments[0].toLowerCase();
      const matchedTool = findToolByIdOrAlias(routeId);
      if (matchedTool && pathSegments.length === 1) {
        selectedToolId = matchedTool.id;
        activeTab = 'tools';
        is404 = false;
      } else {
        is404 = true;
      }
    }
  }
  

  const [searchQuery, setSearchQuery] = useState('');
  
  // Theme & User Authentication states
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      return savedTheme === 'dark';
    }
    // Detect OS-level system theme preference
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true; // Default to dark mode
  });
  const [user, setUser] = useState<User | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  
  // Auth Form inputs
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Favorites state (persisted client side)
  const [favorites, setFavorites] = useState<string[]>(['merge_pdf', 'compress_image', 'text_to_speech']);

  // Global download popup states
  const [showGlobalDownload, setShowGlobalDownload] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState('');
  const [downloadName, setDownloadName] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [isDonationDisabled, setIsDonationDisabled] = useState(false);

  const fetchConfig = async (retries = 2) => {
    try {
      const res = await fetch('/api/config');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        setIsDonationDisabled(!!data.isDonationDisabled);
      }
    } catch (e) {
      if (retries > 0) {
        setTimeout(() => fetchConfig(retries - 1), 1000);
      } else {
        setIsDonationDisabled(false);
      }
    }
  };

  const upiId = "bhardwajpankaj267-2@okaxis";
  const upiOwnerName = "Pankaj Bhardwaj";

  // Global download interception setup
  useEffect(() => {
    const originalCreateElement = document.createElement;
    document.createElement = function <K extends keyof HTMLElementTagNameMap>(
      tagName: K,
      options?: ElementCreationOptions
    ): HTMLElementTagNameMap[K] {
      const element = originalCreateElement.call(document, tagName, options);
      if (tagName.toLowerCase() === 'a') {
        const anchor = element as HTMLAnchorElement;
        const originalClick = anchor.click;
        anchor.click = function() {
          if (anchor.hasAttribute('download') && !(anchor as any).__bypassModal) {
            const fileHref = anchor.href || anchor.getAttribute('href');
            const fileDownload = anchor.getAttribute('download') || 'download';
            if (fileHref) {
              setDownloadUrl(fileHref);
              setDownloadName(fileDownload);
              setShowGlobalDownload(true);
            }
          }
          return originalClick.apply(this, arguments);
        };
      }
      return element;
    };

    return () => {
      document.createElement = originalCreateElement;
    };
  }, []);

  // UPI QR Code Generator
  useEffect(() => {
    if (showGlobalDownload) {
      const upiUri = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(upiOwnerName)}&cu=INR`;
      QRCode.toDataURL(upiUri, {
        width: 350,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff'
        },
        errorCorrectionLevel: 'H'
      })
      .then(url => {
        setQrDataUrl(url);
      })
      .catch(err => {
        console.error('Failed to generate secure QR code for download modal:', err);
      });
    }
  }, [showGlobalDownload]);

  const handlePopupDownload = () => {
    if (!downloadUrl) return;
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = downloadName || 'download';
    (a as any).__bypassModal = true;
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText('https://pdftoolkitpro.online');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    // Sync dark mode style injection
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  // Always scroll to top when changing routes, opening a tool, or switching tabs
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname, selectedToolId, activeTab]);

  // Redirect admin from 'tickets' tab to 'admin' tab (admin manages tickets in admin portal)
  useEffect(() => {
    if ((activeTab === 'tickets' || activeTab === 'support' || activeTab === 'support-tickets') && user?.role === 'admin') {
      navigate('/admin');
    }
  }, [activeTab, user]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 1. Ctrl+K or Cmd+K: Open/Focus the search bar
      if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        
        // Navigate back to tools if we are on a tool subpage or different tab
        if (activeTab !== 'tools' || selectedToolId !== null) {
          navigate('/');
        }
        
        // Focus the search input element
        setTimeout(() => {
          const searchInput = document.getElementById('nav-search-input') as HTMLInputElement | null;
          if (searchInput) {
            searchInput.focus();
            searchInput.select();
          }
        }, 50);
      }

      // 2. Esc: Close any active modal
      if (event.key === 'Escape') {
        setShowAuthModal(false);
        setAuthError(null);
        setShowGlobalDownload(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeTab, selectedToolId, navigate]);

  // Restore user session on mount
  const checkSession = async (retries = 2) => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      }
    } catch (e) {
      if (retries > 0) {
        setTimeout(() => checkSession(retries - 1), 1000);
      }
    }
  };

  useEffect(() => {
    checkSession();
    fetchConfig();
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [activeTab]);

  const handleToggleFavorite = (toolId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites(prev => {
      if (prev.includes(toolId)) {
        return prev.filter(id => id !== toolId);
      } else {
        return [...prev, toolId];
      }
    });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput, password: passwordInput }),
      });
      const data = await res.json();
      if (res.ok) {
        setUser(data.user);
        setShowAuthModal(false);
        setEmailInput('');
        setPasswordInput('');
        if (data.user?.role === 'admin') {
          navigate('/admin');
        }
      } else {
        setAuthError(data.error || 'Authentication failed.');
      }
    } catch (err) {
      setAuthError('Connection error.');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      navigate('/');
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddRecentFile = async (file: { name: string; size: string; type: string; toolUsed: string }) => {
    try {
      await fetch('/api/recent-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(file),
      });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b0e14] text-slate-800 dark:text-slate-200 transition-colors duration-300 w-full max-w-[100vw] overflow-x-hidden">
      
      {/* Top Banner: All files encrypted & auto-deleted after processing */}
      <div className="w-full bg-emerald-500/10 dark:bg-emerald-950/20 border-b border-emerald-500/15 py-1.5 overflow-hidden relative z-50">
        <div className="max-w-[1850px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 relative">
          <div className="animate-sweep-horizontal whitespace-nowrap inline-block">
            <span className="animate-pop-up-down inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold text-[11px] sm:text-xs uppercase tracking-wider">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
              All files encrypted & auto-deleted after processing.
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Header */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          navigate('/' + (tab === 'tools' ? '' : tab));
        }}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        user={user}
        onLogout={handleLogout}
        isDonationDisabled={isDonationDisabled}
      />

      {/* Main Content Area Routing */}
      <main className="flex-grow">
        {pathSegments.length > 0 && !is404 && (
          <div className="border-b border-slate-200/50 dark:border-zinc-800/40 bg-white/50 dark:bg-[#0c1017]/40 backdrop-blur-sm">
            <div className="max-w-[1850px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-3">
              <Breadcrumbs pathSegments={pathSegments} />
            </div>
          </div>
        )}
        <ErrorBoundary>
          <Suspense fallback={<PageSkeleton />}>
        {is404 ? (
          <NotFoundView allToolsList={allToolsList} />
        ) : selectedToolId ? (
          <>
            {(() => {
              const currentTool = findToolByIdOrAlias(selectedToolId);
              const seoData = getToolSeoContent(selectedToolId);
              if (currentTool || seoData) {
                const title = seoData?.seoTitle || currentTool?.seoTitle || `${currentTool?.name || 'PDF Tool'} | Free Online PDF Toolkit Pro`;
                const description = seoData?.seoDescription || currentTool?.seoDescription || currentTool?.description || 'Free browser-native PDF and document tool.';
                const canonical = seoData?.canonicalUrl || `https://pdftoolkitpro.online/tools/${selectedToolId}`;
                const keywords = seoData?.secondaryKeywords 
                  ? [seoData.primaryKeyword, ...seoData.secondaryKeywords] 
                  : (currentTool?.seoKeywords || ['PDF tools', 'online converter']);
                const toolSchema = currentTool ? generateToolSchema(currentTool, seoData) : null;
                const ogImage = `https://pdftoolkitpro.online/og-image.svg?title=${encodeURIComponent(title)}`;
                return (
                  <SEO
                    title={title}
                    description={description}
                    canonical={canonical}
                    keywords={keywords}
                    schema={toolSchema}
                    ogImage={ogImage}
                    ogType="website"
                  />
                );
              }
              return null;
            })()}
            {isConverterTool(selectedToolId) ? (
              <ConverterView
                initialToolId={selectedToolId}
                onBackToTools={() => navigate('/')}
                onAddRecentFile={handleAddRecentFile}
              />
            ) : (
              <ToolActiveView
                toolId={selectedToolId}
                onBack={() => navigate('/')}
                user={user}
                onAddRecentFile={handleAddRecentFile}
              />
            )}
          </>
        ) : activeTab === 'tools' ? (
          <>
            
            {/* SEO and Schema for Home Page */}
            <SEO 
              title={location.pathname.startsWith('/tools') ? "All Free Online PDF & Document Tools | PDF Toolkit Pro" : "Free Online PDF Tools | Edit, Convert & Manage PDFs - PDF Toolkit Pro"}
              description="Free online PDF tools to convert, merge, compress, edit, split, and sign PDFs securely in your browser. Fast, free, and no installation required."
              canonical={location.pathname.startsWith('/tools') ? "https://pdftoolkitpro.online/tools" : "https://pdftoolkitpro.online/"}
              keywords={[
                'PDF tools online',
                'free PDF tools',
                'online PDF tools',
                'PDF toolkit',
                'PDF converter',
                'pdf toolkit pro',
                'pdftoolkitpro.online',
                'free online pdf editor',
                'convert pdf to word online',
                'merge pdf online free',
                'split pdf pages securely',
                'compress pdf online',
                'e-sign pdf documents',
                'ai ocr document scanner',
                'offline browser-native pdf tools'
              ]}
              schema={[
                {
                  "@type": "WebSite",
                  "@id": "https://pdftoolkitpro.online/#website",
                  "name": "PDF Toolkit Pro",
                  "url": "https://pdftoolkitpro.online",
                  "potentialAction": {
                    "@type": "SearchAction",
                    "target": "https://pdftoolkitpro.online/?q={search_term_string}",
                    "query-input": "required name=search_term_string"
                  }
                },
                {
                  "@type": "Organization",
                  "@id": "https://pdftoolkitpro.online/#organization",
                  "name": "PDF Toolkit Pro",
                  "url": "https://pdftoolkitpro.online",
                  "logo": "https://pdftoolkitpro.online/logo.png",
                  "sameAs": [
                    "https://twitter.com/pdftoolkitpro"
                  ]
                },
                {
                  "@type": "SoftwareApplication",
                  "@id": "https://pdftoolkitpro.online/#software",
                  "name": "PDF Toolkit Pro",
                  "operatingSystem": "All (Web Browser, Windows, macOS, Linux, iOS, Android)",
                  "applicationCategory": "UtilitiesApplication",
                  "browserRequirements": "Requires HTML5 compatible browser",
                  "offers": {
                    "@type": "Offer",
                    "price": "0.00",
                    "priceCurrency": "USD",
                    "availability": "https://schema.org/InStock"
                  },
                  "featureList": [
                    "PDF Editor",
                    "PDF Merge",
                    "PDF Split",
                    "Compress PDF",
                    "PDF to Word",
                    "Word to PDF",
                    "AI OCR",
                    "Text to Speech",
                    "Sign PDF",
                    "Draw Signature",
                    "Password Protection"
                  ]
                },
                {
                  "@type": "FAQPage",
                  "@id": "https://pdftoolkitpro.online/#faq",
                  "mainEntity": [
                    {
                      "@type": "Question",
                      "name": "Is PDF Toolkit Pro really free?",
                      "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "Yes! PDF Toolkit Pro is 100% free with no hidden charges, subscription requirements, or annoying watermarks on your document outputs."
                      }
                    },
                    {
                      "@type": "Question",
                      "name": "Are my files safe on pdftoolkitpro.online?",
                      "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "Absolutely. Most of our tools run entirely client-side inside your browser, which means your documents and personal signatures never touch any cloud server. For AI-powered tools, files are processed instantly and deleted immediately, ensuring maximum compliance and privacy."
                      }
                    },
                    {
                      "@type": "Question",
                      "name": "What kind of tools does PDF Toolkit Pro offer?",
                      "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "PDF Toolkit Pro offers a comprehensive set of browser tools: PDF merger, PDF page splitter, PDF compression, e-signatures, password protect/unlock, JPEG/PNG to PDF, PDF to editable Word/Excel formats, AI OCR scanner, AI text enhancer, and robust Text to Speech generation."
                      }
                    },
                    {
                      "@type": "Question",
                      "name": "Do I need to download or install any software?",
                      "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "No. Everything works directly in your web browser. You do not need to install any Chrome extensions, desktop apps, or mobile software."
                      }
                    }
                  ]
                }
              ]}
            />

            <ToolGrid
              onSelectTool={(id) => navigate(id ? '/tools/' + id : '/')}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              allToolsList={allToolsList}
            />

            {/* Static Landing Page Blocks (Blog Tutorials, Architecture Guide, FAQs, Trusted Section) */}
            {searchQuery === '' && (
              <>
                {/* 1. Featured Document Guides & Tutorials Section */}
                <section className="py-10 bg-slate-50/70 dark:bg-zinc-900/30 border-t border-slate-200/80 dark:border-zinc-800 px-4 sm:px-6 lg:px-8 xl:px-12">
                  <div className="max-w-[1850px] mx-auto space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Knowledge Base &amp; Tutorials</span>
                        </div>
                        <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-zinc-50 tracking-tight">
                          Learn How to Master PDFs &amp; Digital Documents
                        </h2>
                        <p className="text-slate-500 dark:text-zinc-400 text-xs sm:text-sm max-w-2xl leading-relaxed">
                          Expert tutorials, step-by-step optimization walkthroughs, and legal compliance guidelines for students, lawyers, and business professionals.
                        </p>
                      </div>

                      <a
                        href="/blog"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                            e.preventDefault();
                            navigate('/blog');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 self-start sm:self-end transition-colors no-underline"
                      >
                        <span>Explore all {initialBlogPosts.length}+ Guides</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {initialBlogPosts.slice(0, 6).map((post) => (
                        <a
                          key={post.id}
                          href={`/blog/${post.id}`}
                          onClick={(e) => {
                            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                              e.preventDefault();
                              navigate(`/blog/${post.id}`);
                            }
                          }}
                          className="group bg-white dark:bg-zinc-950 rounded-2xl border border-slate-200 dark:border-zinc-800 hover:border-blue-500/50 dark:hover:border-blue-500/40 p-4 transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 flex flex-col justify-between no-underline text-inherit"
                        >
                          <div className="space-y-3">
                            <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-100 dark:bg-zinc-900">
                              <img
                                src={post.image || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80'}
                                alt={post.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                loading="lazy"
                              />
                              <span className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-md">
                                {post.category || 'Tutorial'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-slate-400 dark:text-zinc-500">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {post.readTime || '5 min read'}
                              </span>
                              <span>•</span>
                              <span>{post.date || '2026'}</span>
                            </div>

                            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 line-clamp-2 leading-snug">
                              {post.title}
                            </h3>

                            <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-3 leading-relaxed">
                              {post.excerpt}
                            </p>
                          </div>

                          <div className="pt-3 mt-3 border-t border-slate-100 dark:border-zinc-900 flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-blue-400">
                            <span>Read Complete Guide</span>
                            <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                </section>

                {/* 1B. Real-World Document Workflows & Format Standards */}
                <section className="py-10 bg-white dark:bg-zinc-950 border-t border-slate-200/80 dark:border-zinc-800 px-4 sm:px-6 lg:px-8 xl:px-12">
                  <div className="max-w-[1850px] mx-auto space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div className="space-y-1 max-w-3xl">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          <FileText className="h-3.5 w-3.5" />
                          <span>Practical Use Cases &amp; Standards</span>
                        </div>
                        <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-zinc-50 tracking-tight">
                          Built for Real-World Document Workflows
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">
                          From meeting strict government exam portal upload caps to preparing signed contracts and accessible spreadsheets, follow tested workflows documented in our{' '}
                          <a
                            href="/docs"
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                e.preventDefault();
                                navigate('/docs');
                              }
                            }}
                            className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                          >
                            User Guide &amp; Architecture Reference
                          </a>.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-zinc-900/30 border border-slate-200/70 dark:border-zinc-800 space-y-3 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="h-9 w-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <GraduationCap className="h-4.5 w-4.5" />
                          </div>
                          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                            Students &amp; Exam Portals
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                            Government, scholarship, and university portals enforce strict file caps (often 100 KB–500 KB) and passport photo dimensions. Resize ID photos cleanly, combine marksheets into one ordered PDF, and compress without blurring roll numbers or QR codes.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200/60 dark:border-zinc-800 text-[11px] font-semibold">
                          <a href="/tools/passport_photo" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/passport_photo'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">Passport Photo Maker</a>
                          <a href="/tools/compress_pdf" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/compress_pdf'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">Compress PDF</a>
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-zinc-900/30 border border-slate-200/70 dark:border-zinc-800 space-y-3 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="h-9 w-9 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <Briefcase className="h-4.5 w-4.5" />
                          </div>
                          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                            Job Seekers &amp; Resumes
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                            Preserve selectable text for Applicant Tracking Systems (ATS), merge cover letters with portfolios, fix sideways mobile scans, and sign offer letters locally without installing desktop suites.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200/60 dark:border-zinc-800 text-[11px] font-semibold">
                          <a href="/tools/merge_pdf" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/merge_pdf'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">Merge PDF</a>
                          <a href="/tools/sign_pdf" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/sign_pdf'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">Sign PDF</a>
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-zinc-900/30 border border-slate-200/70 dark:border-zinc-800 space-y-3 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="h-9 w-9 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                            <Building2 className="h-4.5 w-4.5" />
                          </div>
                          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                            Small Business &amp; Finance
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                            Extract itemized tables from supplier invoices using AI OCR, split monthly bank statements into individual client receipts, convert Word proposals to fixed-layout PDFs, and protect tax packs with passwords.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200/60 dark:border-zinc-800 text-[11px] font-semibold">
                          <a href="/tools/pdf_ocr" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/pdf_ocr'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">AI OCR Scanner</a>
                          <a href="/tools/protect_pdf" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/protect_pdf'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">Password Protect</a>
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-zinc-900/30 border border-slate-200/70 dark:border-zinc-800 space-y-3 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="h-9 w-9 rounded-xl bg-amber-600/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                            <Scale className="h-4.5 w-4.5" />
                          </div>
                          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                            Legal &amp; Long-Term Archiving
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                            Understand ISO 19005 (PDF/A) font embedding rules, apply sequential page numbers to court exhibits, flatten handwritten signatures into PDF streams, and strip unwanted draft pages before filing.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200/60 dark:border-zinc-800 text-[11px] font-semibold">
                          <a href="/tools/page_numbers" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/tools/page_numbers'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">Add Page Numbers</a>
                          <a href="/blog/pdf-a-archiving-guide-long-term-document-preservation" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); navigate('/blog/pdf-a-archiving-guide-long-term-document-preservation'); } }} className="text-blue-600 dark:text-blue-400 hover:underline">PDF/A Archiving Guide</a>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 2. Comprehensive Editorial Guide & Architecture Section */}
                <section className="py-12 bg-slate-50/50 dark:bg-zinc-900/20 border-t border-slate-200/80 dark:border-zinc-800 px-4 sm:px-6 lg:px-8 xl:px-12">
                  <div className="max-w-[1850px] mx-auto space-y-10">
                    <div className="max-w-3xl space-y-2">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Security, Privacy &amp; Transparency</span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-zinc-50 tracking-tight">
                        Why PDF Toolkit Pro: Privacy-First Architecture With Honest Processing Guarantees
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">
                        Core PDF assembly, page editing, signatures, and image conversions run locally inside your browser. Specialized AI OCR, translation, deep Ghostscript compression, and QPDF encryption endpoints process files over HTTPS in ephemeral memory and delete them immediately after returning your result.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      
                      {/* Pillar 1 */}
                      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800/80 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                          <Lock className="h-4.5 w-4.5" />
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                          Browser-Native Core PDF &amp; Image Engine
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                          PDF merging, splitting, page rotation, page deletion, watermarking, e-signing, image resizing, and passport photo cropping execute directly inside your browser&apos;s local memory via JavaScript and WebAssembly—so routine edits complete instantly without waiting for server queues.
                        </p>
                      </div>

                      {/* Pillar 2 */}
                      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800/80 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                          <ShieldCheck className="h-4.5 w-4.5" />
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                          Zero-Retention Ephemeral Processing
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                          When you use server-assisted tools such as deep PDF compression, AES-256 QPDF encryption/unlock, AI OCR, or document translation, payloads travel over TLS/HTTPS, process transiently without building permanent file archives, and are purged right after your download finishes.
                        </p>
                      </div>

                      {/* Pillar 3 */}
                      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800/80 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                          <Sparkles className="h-4.5 w-4.5" />
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                          Universal Format Interoperability
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                          Bridge documents, spreadsheets, images, and audio in one workspace. Convert between PDF, DOCX, XLSX, CSV, HTML, and image formats (JPG, PNG, WebP, SVG), or use AI OCR and Text-to-Speech when working with scanned papers and study notes.
                        </p>
                      </div>

                      {/* Pillar 4 */}
                      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800/80 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-amber-600/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                          <Zap className="h-4.5 w-4.5" />
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                          No Installation &amp; Zero Account Walls
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                          Unlike desktop installers or freemium sites that lock downloads behind forced sign-ups and credit cards, PDF Toolkit Pro opens immediately in Chrome, Edge, Safari, and Firefox on Windows, macOS, Linux, iOS, and Android.
                        </p>
                      </div>

                      {/* Pillar 5 */}
                      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800/80 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-rose-600/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
                          <FileText className="h-4.5 w-4.5" />
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                          Watermark-Free Professional Output
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                          Every exported PDF, Word file, spreadsheet, and resized image is delivered clean—with zero promotional stamps, cover sheets, or artificial page caps on your resumes, invoices, and official forms.
                        </p>
                      </div>

                      {/* Pillar 6 */}
                      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800/80 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                          <Laptop className="h-4.5 w-4.5" />
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                          Smart Offline-Ready PWA Support
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                          Built with Progressive Web App caching and keyboard shortcuts (Ctrl/Cmd+K to jump to any tool), client-side utilities keep working smoothly across slow or intermittent connections.
                        </p>
                      </div>

                    </div>

                    {/* Deep-Dive Technical Guide & Comparison Reference */}
                    <div className="pt-8 border-t border-slate-200/80 dark:border-zinc-800/80 space-y-8">
                      <div className="space-y-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                          Technical Overview &amp; Architecture Reference
                        </span>
                        <h3 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-zinc-50 tracking-tight">
                          How Hybrid Browser-First PDF Processing Balances Speed, Accuracy &amp; Privacy
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed max-w-4xl">
                          Traditional online PDF converters upload every file—even simple page rotations or two-file merges—to remote queues that retain documents for hours. PDF Toolkit Pro takes a browser-first approach: structural PDF and image edits run directly in your local memory, while heavy stream re-compression, QPDF AES-256 encryption, and AI vision tasks execute over encrypted ephemeral endpoints with zero permanent storage.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                        <div className="space-y-4">
                          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2">
                            <h4 className="font-display font-bold text-slate-900 dark:text-zinc-100 text-sm sm:text-base flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-blue-600 text-xs font-bold">1</span>
                              Client-Side PDF Object Assembly &amp; Local Memory Execution
                            </h4>
                            <p>
                              When you merge contracts, extract page ranges, add Bates-style page numbers, draw a handwritten signature, or crop passport photos, byte streams are parsed and re-assembled directly inside your device&apos;s browser tab. Routine jobs never cross the public network, keeping sensitive drafts under your control.
                            </p>
                          </div>

                          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2">
                            <h4 className="font-display font-bold text-slate-900 dark:text-zinc-100 text-sm sm:text-base flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 text-xs font-bold">2</span>
                              Clear Separation Between Local &amp; Ephemeral Server Tools
                            </h4>
                            <p>
                              Transparency matters for privacy compliance. Read our{' '}
                              <a
                                href="/docs"
                                onClick={(e) => {
                                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                    e.preventDefault();
                                    navigate('/docs');
                                  }
                                }}
                                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                              >
                                processing table in the User Guide
                              </a>{' '}
                              and our{' '}
                              <a
                                href="/privacy"
                                onClick={(e) => {
                                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                    e.preventDefault();
                                    navigate('/privacy');
                                  }
                                }}
                                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                              >
                                Privacy Policy
                              </a>{' '}
                              to see exactly which tools stay 100% offline in your browser and which invoke transient HTTPS processing with automatic immediate cleanup.
                            </p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2">
                            <h4 className="font-display font-bold text-slate-900 dark:text-zinc-100 text-sm sm:text-base flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-100 text-purple-600 text-xs font-bold">3</span>
                              ISO 32000 AES-256 Encryption &amp; Stream Optimization
                            </h4>
                            <p>
                              For password protection, unlocking authorized files, and aggressive Ghostscript-backed size reduction, our backend runs temporary single-job subprocesses that write only to isolated temporary buffers and delete intermediate files in a guaranteed cleanup handler as soon as the encrypted output streams back to you.
                            </p>
                          </div>

                          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2">
                            <h4 className="font-display font-bold text-slate-900 dark:text-zinc-100 text-sm sm:text-base flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-amber-600 text-xs font-bold">4</span>
                              Multi-Format Codecs: Documents, Spreadsheets, Photos &amp; Media
                            </h4>
                            <p>
                              Beyond PDF operations, transform photos and documents across DOCX, XLSX, CSV, SVG, WebP, PNG, and JPG, create MP4 slideshows with custom audio tracks using browser Canvas/MediaRecorder APIs, and convert long readings into spoken audio with Text to Speech.
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Side-by-Side Comparison Matrix */}
                      <div className="p-6 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-4">
                        <div className="space-y-1">
                          <h4 className="font-display font-bold text-slate-900 dark:text-zinc-100 text-sm sm:text-base">
                            Comparison Matrix: PDF Toolkit Pro vs Traditional Cloud Converters
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            How a browser-first architecture compares against account-gated cloud upload platforms.
                          </p>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400">
                                <th className="py-2.5 pr-4 font-semibold">Evaluation Criteria</th>
                                <th className="py-2.5 px-4 font-semibold text-blue-600 dark:text-blue-400">PDF Toolkit Pro</th>
                                <th className="py-2.5 pl-4 font-semibold text-slate-500">Traditional Cloud Converters</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70 dark:divide-zinc-800/70 text-slate-700 dark:text-zinc-300">
                              <tr>
                                <td className="py-3 pr-4 font-medium">Core Merge, Split &amp; Image Edits</td>
                                <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-semibold">Processed locally inside browser RAM</td>
                                <td className="py-3 pl-4 text-rose-600 dark:text-rose-400">Every file uploaded to remote queues</td>
                              </tr>
                              <tr>
                                <td className="py-3 pr-4 font-medium">Document Storage &amp; Retention</td>
                                <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-semibold">Zero permanent file archives; ephemeral temp cleanup</td>
                                <td className="py-3 pl-4 text-rose-600 dark:text-rose-400">Cached on server disks for hours</td>
                              </tr>
                              <tr>
                                <td className="py-3 pr-4 font-medium">Processing Speed &amp; Latency</td>
                                <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-semibold">Instant local execution on core tools</td>
                                <td className="py-3 pl-4 text-amber-600 dark:text-amber-400">Limited by upload/download queue wait times</td>
                              </tr>
                              <tr>
                                <td className="py-3 pr-4 font-medium">Document Watermarking</td>
                                <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-semibold">100% Watermark-Free output</td>
                                <td className="py-3 pl-4 text-rose-600 dark:text-rose-400">Often stamps promotional watermarks</td>
                              </tr>
                              <tr>
                                <td className="py-3 pr-4 font-medium">Usage Paywalls &amp; Sign-Ups</td>
                                <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-semibold">Free access with no account required</td>
                                <td className="py-3 pl-4 text-amber-600 dark:text-amber-400">Often limited to 1–2 free tasks/day</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                    </div>
                  </div>
                </section>

                {/* 3. Frequently Asked Questions (Expanded & Comprehensive) */}
                <section className="py-12 bg-white dark:bg-zinc-950 border-t border-b border-slate-200 dark:border-zinc-900 px-4 sm:px-6 lg:px-8 xl:px-12">
                  <div className="max-w-[1850px] mx-auto space-y-6">
                    <div className="text-center max-w-3xl mx-auto space-y-1">
                      <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-zinc-50 tracking-tight">
                        Frequently Asked Questions
                      </h2>
                      <p className="text-slate-400 text-xs sm:text-sm">
                        Everything you need to know about browser-native document processing, ephemeral AI tools, and file compatibility.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          Are my sensitive documents secure?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Yes. Core PDF merges, splits, rotations, e-signatures, and image conversions execute locally inside your browser. Server-assisted tools (AI OCR, translation, deep compression, AES-256 protection) run over HTTPS and delete temporary files immediately.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          Is PDF Toolkit Pro really 100% free?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Yes! There are no forced subscriptions, hidden fees, or sign-up gates. All PDF, image, and AI utilities are open and free to use, sustained by non-intrusive ads and optional community support.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          Do I need to install any software or plugins?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          No installation is required. Everything runs directly in Chrome, Edge, Safari, or Firefox across Windows, macOS, Linux, iOS, and Android devices.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          Can I electronically sign documents safely?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Yes, our Sign PDF and Draw Signature tools allow you to draw, upload, or type your signature and flatten it locally onto your PDF pages without uploading contracts anywhere.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          What image formats can I convert to video?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Our Image to Video tool supports JPG, PNG, WebP, GIF, BMP, TIFF, and SVG slides. You can add custom background music (MP3, WAV) and export video directly in the browser.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          Does PDF compression degrade visual quality?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Compression presets (Screen, eBook, Print) downsample heavy images and strip redundant metadata while preserving vector text crispness for government portals and email attachments.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          How does the AI OCR document scanner work?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Our AI OCR scanner extracts selectable text and structured table data from scanned PDFs and photos—helpful for invoices, forms, and lecture notes—without keeping copies on disk.
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                        <h3 className="font-bold text-slate-900 dark:text-zinc-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <HelpCircle className="h-4 w-4 text-blue-500 shrink-0" />
                          Will there be any watermark on my files?
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                          Never. All files generated or edited through PDF Toolkit Pro are 100% clean with zero promotional watermarks or branding added to your documents.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 4. Featured / Trusted Section */}
                <section className="py-8 bg-slate-50/80 dark:bg-zinc-900/30 border-b border-slate-200 dark:border-zinc-800 px-4 sm:px-6 lg:px-8 xl:px-12">
                  <div className="max-w-[1850px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-0.5">
                        Featured &amp; Trusted
                      </div>
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                        Recognized on LaunchNest
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        PDF Toolkit Pro is featured as a modern, client-side document utility platform.
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center justify-center">
                      <a href="https://launchnest.io/p/pdf-toolkit-pro" target="_blank" rel="noopener noreferrer">
                        <img src="https://launchnest.io/badge/pdf-toolkit-pro.svg?variant=featured" alt="PDF Toolkit Pro on LaunchNest" width="220" height="56" />
                      </a>
                    </div>
                  </div>
                </section>
              </>
            )}
          </>
        ) : activeTab === 'dashboard' ? (
          <DashboardView
            user={user}
            favorites={favorites}
            onSelectTool={(id) => navigate(id ? '/tools/' + id : '/')}
            allToolsList={allToolsList}
          />
        ) : activeTab === 'converter' ? (
          <ConverterView
            onBackToTools={() => navigate('/')}
            onAddRecentFile={handleAddRecentFile}
          />
        ) : (activeTab === 'donation' || activeTab === 'pricing') ? (
          (isDonationDisabled && user?.role !== 'admin') ? (
            <div className="py-20 px-4 text-center space-y-4 max-w-md mx-auto animate-fade-in">
              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-5 rounded-2xl">
                <p className="text-sm font-bold text-amber-800 dark:text-amber-400">
                  Donations Temporarily Paused
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Our donation and server support program is currently paused by the administrator. Please rest assured all our core PDF tools and utilities remain completely free of charge.
                </p>
              </div>
              <button
                onClick={() => navigate('/')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-all shadow-sm"
              >
                Go back to Home
              </button>
            </div>
          ) : (
            <DonationView
              onBackToTools={() => navigate('/')}
              user={user}
              isDonationDisabled={isDonationDisabled}
              onToggleDonation={(disabled) => setIsDonationDisabled(disabled)}
              isPricingRoute={activeTab === 'pricing'}
            />
          )
        ) : activeTab === 'blog' ? (
          <BlogView user={user} postId={pathSegments[1]} />
        ) : (activeTab === 'tickets' || activeTab === 'support' || activeTab === 'support-tickets') ? (
          <ContactView
            user={user}
            onLoginRequest={() => {
              setShowAuthModal(true);
            }}
          />
        ) : (activeTab === 'about' || activeTab === 'privacy' || activeTab === 'cookies' || activeTab === 'cookie-policy' || activeTab === 'terms' || activeTab === 'disclaimer' || activeTab === 'contact') ? (
          <InfoPagesView
            initialSection={(activeTab === 'cookie-policy' ? 'cookies' : activeTab) as 'about' | 'privacy' | 'terms' | 'disclaimer' | 'contact' | 'cookies'}
            onNavigateToTickets={() => navigate('/tickets')}
          />
        ) : activeTab === 'docs' ? (
          <DocumentationView />
        ) : activeTab === 'admin' ? (
          <AdminView 
            user={user} 
            isDonationDisabled={isDonationDisabled}
            onToggleDonation={(disabled) => setIsDonationDisabled(disabled)}
            onAddRecentFile={handleAddRecentFile}
            onNavigateToBlog={(postId) => navigate(postId ? `/blog/${postId}` : '/blog')}
            onLoginRequest={() => {
              setShowAuthModal(true);
            }}
          />
        ) : null}
          </Suspense>
        </ErrorBoundary>
      </main>

      {/* Shared Footer panel across all pages */}
      {!is404 && (
        <Footer setActiveTab={(tab) => navigate('/' + (tab === 'tools' ? '' : tab))} setSelectedToolId={(id) => navigate(id ? '/tools/' + id : '/')} isDonationDisabled={isDonationDisabled} />
      )}

      {/* Administrator Sign In Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative space-y-6">
            <button
              onClick={() => { setShowAuthModal(false); setAuthError(null); }}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer text-sm"
            >
              Close
            </button>

            <div className="text-center space-y-1">
              <h2 className="text-2xl font-bold font-display text-slate-900 dark:text-zinc-50">
                Administrator Sign In
              </h2>
              <p className="text-xs text-slate-400 dark:text-zinc-500">
                Sign in with an authorized administrator account to manage guides and support tickets.
              </p>
            </div>

            {authError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-xs font-semibold text-rose-700 dark:text-rose-400 rounded-xl border border-rose-500/10 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="admin@pdftoolkitpro.online"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/40 rounded-xl outline-none focus:border-blue-500 text-sm dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/40 rounded-xl outline-none focus:border-blue-500 text-sm dark:text-zinc-100"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm cursor-pointer transition-all hover:scale-[1.01]"
              >
                Sign In Securely
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Exquisite Global Download / Donation Support Modal Popover */}
      {showGlobalDownload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative space-y-6 overflow-y-auto max-h-[90vh] animate-popup-bounce">
            <button
              onClick={() => { setShowGlobalDownload(false); }}
              className="absolute right-4 top-4 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer rounded-full hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
              title="Close panel"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Success Message Header */}
            <div className="text-center space-y-3">
              <div className="h-14 w-14 bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner shadow-emerald-500/10">
                <CheckCircle className="h-8 w-8 animate-pulse" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 font-display leading-tight">
                This task has been processed successfully!
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Your file has been generated and is ready for download.
              </p>
            </div>

            {/* Direct Download Button */}
            <div className="space-y-2">
              <button
                onClick={handlePopupDownload}
                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01] active:scale-[0.99] shadow-lg shadow-blue-500/25"
              >
                <Download className="h-5 w-5" />
                Download file
              </button>
              {downloadName && (
                <p className="text-[10px] text-center text-slate-400 font-mono truncate max-w-full px-4">
                  File name: {downloadName}
                </p>
              )}
            </div>

            {/* Spread the Word Section */}
            <div className="p-4 bg-slate-50 dark:bg-zinc-900/40 rounded-2xl border border-slate-100 dark:border-zinc-900/60 text-center space-y-3">
              <div className="space-y-1">
                <h4 className="font-bold text-xs text-slate-800 dark:text-zinc-200">
                  How can you thank us? Spread the word!
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                  Please share the tool to inspire more productive people!
                </p>
              </div>
              <div className="flex gap-2 justify-center">
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl text-[11px] font-bold text-slate-700 dark:text-zinc-300 transition-all cursor-pointer shadow-sm"
                >
                  <Copy className="h-3.5 w-3.5 text-blue-500" />
                  {copied ? 'Copied Link!' : 'Copy Link'}
                </button>
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent('Hey! Check out this awesome Free PDF and AI toolkit: https://pdftoolkitpro.online')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-bold transition-all cursor-pointer shadow-sm shadow-emerald-500/10"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share to WhatsApp
                </a>
              </div>
            </div>

            {/* Donation Support Section */}
            {!isDonationDisabled && (
              <div className="border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 bg-slate-50 dark:bg-zinc-900/20 text-center space-y-4">
                <div className="space-y-1">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-zinc-100 flex items-center justify-center gap-1 leading-snug">
                    A Tiny Support Keeps This Platform Running ❤️
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-normal px-1">
                    You can donate any small amount of your choice. Your small contribution helps keep our servers running and maintains the domain so we can continue serving you completely free tools!
                  </p>
                </div>

                {/* Rendered UPI QR Code */}
                <div className="flex flex-col items-center justify-center">
                  <div className="w-56 h-56 bg-white rounded-2xl shadow-md overflow-hidden flex items-center justify-center p-3 border border-slate-100 relative">
                    {qrDataUrl ? (
                      <div className="relative w-full h-full flex items-center justify-center">
                        <img loading="lazy" 
                          src={qrDataUrl} 
                          alt="UPI QR Code" 
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute w-8 h-8 bg-white rounded-full flex items-center justify-center shadow border border-slate-100 p-1">
                          <svg viewBox="0 0 40 40" className="w-full h-full" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M14.5 13.5C14.5 11.01 16.51 9 19 9H21C23.49 9 25.5 11.01 25.5 13.5V15.5H14.5V13.5Z" fill="#34A853" />
                            <path d="M25.5 26.5C25.5 28.99 23.49 31 21 31H19C16.51 31 14.5 28.99 14.5 26.5V24.5H25.5V26.5Z" fill="#F9BC05" />
                            <path d="M13.5 14.5H15.5V25.5H13.5C11.01 25.5 9 23.49 9 21V19C9 16.51 11.01 14.5 13.5 14.5Z" fill="#EA4335" />
                            <path d="M24.5 14.5H26.5C28.99 14.5 31 16.51 31 19V21C31 23.49 28.99 25.5 26.5 25.5H24.5V14.5Z" fill="#4285F4" />
                            <circle cx="20" cy="20" r="4.5" fill="#FFFFFF" />
                            <path d="M19 19H21V21H19V19Z" fill="#4285F4" />
                          </svg>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 gap-1.5">
                        <div className="h-6 w-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                        <p className="text-[10px]">Generating UPI QR...</p>
                      </div>
                    )}
                  </div>
                  
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider mt-3">
                    Scan to Pay with any UPI app
                  </span>
                  <span className="text-[10px] font-extrabold text-slate-800 dark:text-zinc-100 font-mono bg-white dark:bg-zinc-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 mt-1.5 shadow-sm inline-flex items-center gap-1 tracking-wider">
                    <QrIcon className="h-3 w-3 text-blue-500" />
                    UPI ID: {upiId}
                  </span>
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* FLOATING ADMIN QUICK CONTROL WIDGET (Always visible at bottom right for Admin) */}
      {user?.role === 'admin' && (
        <div className="fixed bottom-5 right-5 z-50 animate-fade-in">
          <div className={`p-3 rounded-2xl shadow-2xl border backdrop-blur-md flex items-center gap-3 transition-all ${
            isDonationDisabled 
              ? 'bg-slate-900/95 text-white border-amber-500/50 shadow-amber-500/20' 
              : 'bg-slate-900/95 text-white border-emerald-500/50 shadow-emerald-500/20'
          }`}>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-purple-900/80 text-purple-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400">Admin Control</p>
                <p className="text-xs font-extrabold flex items-center gap-1">
                  Donation Tab: 
                  <span className={isDonationDisabled ? "text-amber-400 font-black" : "text-emerald-400 font-black"}>
                    {isDonationDisabled ? 'OFF (Hidden)' : 'ON (Live)'}
                  </span>
                </p>
              </div>
            </div>

            <button
              onClick={async () => {
                const nextState = !isDonationDisabled;
                try {
                  const res = await fetch('/api/admin/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-user-id': user.id },
                    body: JSON.stringify({ userId: user.id, isDonationDisabled: nextState })
                  });
                  if (res.ok) {
                    setIsDonationDisabled(nextState);
                  }
                } catch(e) {
                  console.error(e);
                }
              }}
              className={`px-3 py-1.5 rounded-xl font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-md ${
                isDonationDisabled
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`}
              title={isDonationDisabled ? "Click to Enable Donation Button on Live Website" : "Click to Disable Donation Button on Live Website"}
            >
              {isDonationDisabled ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Turn ON</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Turn OFF</span>
                </>
              )}
            </button>

            <button
              onClick={() => navigate('/admin')}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
              title="Open Admin Dashboard"
            >
              <Laptop className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* GDPR / CCPA / Google AdSense Cookie Consent Banner & Modal */}
      <CookieConsent onOpenPolicy={() => navigate('/cookies')} />

    </div>
  );
}


export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </HelmetProvider>
  );
}
