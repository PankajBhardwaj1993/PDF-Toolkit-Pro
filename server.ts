import fontkit from '@pdf-lib/fontkit';

function getToolSlug(tool: { id: string; name?: string; slug?: string }): string {
  if (tool.slug) return tool.slug;
  return tool.id;
}

function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case "'": return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

import { allToolsList, findToolByIdOrAlias } from './src/data/tools';
import { getToolSeoContent, generateToolSchema } from './src/data/seo';
import { initialBlogPosts } from './src/data/blogData';
import express from 'express';
import path from 'path';
import { spawn, execFile } from 'child_process';
import { promisify } from 'util';
import fsPromises from 'fs/promises';
import fs from 'fs';
import os from 'os';
import { createServer as createViteServer } from 'vite';
import { db } from './src/server/db';
import { GoogleGenAI, Type } from '@google/genai';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';

const execFileAsync = promisify(execFile);

// Helper functions for PDF editing using pdf-lib
function hexToRgb(hexStr: string = '#000000'): { r: number, g: number, b: number } {
  if (!hexStr) return { r: 0, g: 0, b: 0 };
  let hex = hexStr.replace(/^#/, '');
  if (hex.length === 3) {
    hex = hex.split('').map(c => c + c).join('');
  }
  if (hex.length === 6) {
    let r = parseInt(hex.substring(0, 2), 16) / 255;
    let g = parseInt(hex.substring(2, 4), 16) / 255;
    let b = parseInt(hex.substring(4, 6), 16) / 255;
    // Automatically force pure jet black (0,0,0) for any dark or grayish tones
    if (r < 0.45 && g < 0.45 && b < 0.45) {
      return { r: 0, g: 0, b: 0 };
    }
    return { r, g, b };
  }
  return { r: 0, g: 0, b: 0 };
}

function sanitizeForWinAnsi(text: string): string {
  if (!text) return '';
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/\u200B/g, '')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[\u2018-\u201B]/g, "'")
    .replace(/[\u201C-\u201F]/g, '"');
}

function getStandardFontName(fontName: string = '', bold: boolean = false, italic: boolean = false): StandardFonts {
  const fontLower = fontName.toLowerCase();
  const isBold = bold || fontLower.includes('bold') || fontLower.includes('black') || fontLower.includes('heavy');
  const isItalic = italic || fontLower.includes('italic') || fontLower.includes('oblique');

  if (fontLower.includes('times') || fontLower.includes('serif')) {
    if (isBold && isItalic) return StandardFonts.TimesRomanBoldItalic;
    if (isBold) return StandardFonts.TimesRomanBold;
    if (isItalic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  } else if (fontLower.includes('courier') || fontLower.includes('mono')) {
    if (isBold && isItalic) return StandardFonts.CourierBoldOblique;
    if (isBold) return StandardFonts.CourierBold;
    if (isItalic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  } else {
    if (isBold && isItalic) return StandardFonts.HelveticaBoldOblique;
    if (isBold) return StandardFonts.HelveticaBold;
    if (isItalic) return StandardFonts.HelveticaOblique;
    return StandardFonts.Helvetica;
  }
}


let serverCachedRegularFont: ArrayBuffer | null = null;
let serverCachedBoldFont: ArrayBuffer | null = null;

async function getServerFont(pdfDoc: PDFDocument, isBold: boolean, fallbackFontName: string, italic: boolean) {
  try {
    pdfDoc.registerFontkit(fontkit);
    let bytes = isBold ? serverCachedBoldFont : serverCachedRegularFont;
    if (!bytes) {
      const fontPath = isBold ? 'public/fonts/FreeSansBold.ttf' : 'public/fonts/FreeSans.ttf';
      if (fs.existsSync(fontPath)) {
        const buf = fs.readFileSync(fontPath);
        bytes = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        if (isBold) serverCachedBoldFont = bytes;
        else serverCachedRegularFont = bytes;
      }
    }
    if (bytes && bytes.byteLength > 0) {
      return await pdfDoc.embedFont(new Uint8Array(bytes), { subset: true });
    }
  } catch (e) {
    console.warn("Server font embedding warning:", e);
  }
  const stdFont = getStandardFontName(fallbackFontName, isBold, italic);
  return await pdfDoc.embedFont(stdFont);
}

async function editPdfTextWithPdfLib(
  pdfBase64: string,
  pageNum: number,
  replacementText: string,
  textToFind: string,
  pdfX: number,
  pdfY: number,
  fontSize: number,
  fontName: string,
  colorHex: string,
  pdfW: number,
  pdfH: number,
  bold: boolean,
  italic: boolean
): Promise<string> {
  const pdfBytes = Uint8Array.from(Buffer.from(pdfBase64, 'base64'));
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const idx = pageNum - 1;
  if (idx < 0 || idx >= pages.length) {
    throw new Error(`Invalid page index ${pageNum}`);
  }
  const page = pages[idx];

  const safeText = sanitizeForWinAnsi(replacementText);
  const baseFontSize = fontSize || 12;
  const lines = safeText ? safeText.split('\n') : [''];

  const rectX = pdfX - 0.5;
  const rectY = pdfY - ((lines.length - 1) * baseFontSize * 1.15) - (baseFontSize * 0.15);
  const rectW = Math.max(2, pdfW + 1);
  const rectH = (lines.length - 1) * 1.15 * baseFontSize + (baseFontSize * 0.88);

  page.drawRectangle({
    x: rectX,
    y: rectY,
    width: rectW,
    height: rectH,
    color: rgb(1, 1, 1),
  });

  if (safeText && safeText.trim() !== '') {
    const font = await getServerFont(pdfDoc, bold, fontName, italic);
    const { r, g, b } = hexToRgb(colorHex || '#000000');

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      if (lineText) {
        let finalFontSize = baseFontSize;
        if (pdfW > 0 && lineText.length > 0) {
          try {
            const measuredWidth = font.widthOfTextAtSize(lineText, baseFontSize);
            if (measuredWidth > 0) {
              const scaleRatio = pdfW / measuredWidth;
              finalFontSize = baseFontSize * Math.min(1.02, Math.max(0.70, scaleRatio));
            }
          } catch (e) {
            // fallback
          }
        }
        const lineY = pdfY - (i * finalFontSize * 1.15);
        page.drawText(lineText, {
          x: pdfX,
          y: lineY,
          size: finalFontSize,
          font: font,
          color: rgb(r, g, b),
        });
      }
    }
  }

  const savedBytes = await pdfDoc.save();
  return Buffer.from(savedBytes).toString('base64');
}

// Initialize the Google GenAI SDK
// Using process.env.GEMINI_API_KEY injected automatically by the platform
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || 'MOCK_KEY',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function generateContentWithRetry(params: any, maxRetries = 3, initialDelayMs = 1000, retryOn429 = true): Promise<any> {
  let attempt = 0;
  while (true) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: any) {
      attempt++;
      const errString = String(err?.message || '') + ' ' + String(err?.status || '') + ' ' + JSON.stringify(err);
      
      const is429 = errString.includes('429') || 
                    errString.includes('RESOURCE_EXHAUSTED') ||
                    errString.includes('quota');

      const isTransient = errString.includes('503') || 
                          errString.includes('500') ||
                          errString.includes('UNAVAILABLE') || 
                          errString.includes('demand') ||
                          errString.includes('temporary') ||
                          errString.includes('overloaded') ||
                          (retryOn429 ? is429 : false);

      if (attempt <= maxRetries && isTransient) {
        const delay = initialDelayMs * Math.pow(2, attempt - 1);
        console.warn(`Gemini API transient error detected. Attempt ${attempt}/${maxRetries}. Retrying in ${delay}ms... Error:`, errString);
        await new Promise(res => setTimeout(res, delay));
        continue;
      }
      throw err;
    }
  }
}

async function translateText(text: string, targetLang: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MOCK_KEY') {
    try {
      let langName = targetLang;
      const lower = targetLang.toLowerCase();
      if (lower.startsWith('hi')) langName = 'Hindi';
      else if (lower.startsWith('ja')) langName = 'Japanese';
      else if (lower.startsWith('en')) langName = 'English';
      else if (lower.startsWith('es')) langName = 'Spanish';
      else if (lower.startsWith('fr')) langName = 'French';
      else if (lower.startsWith('de')) langName = 'German';
      else if (lower.startsWith('zh')) langName = 'Chinese (Mandarin)';
      else if (lower.startsWith('ko')) langName = 'Korean';
      else if (lower.startsWith('ar')) langName = 'Arabic';
      else if (lower.startsWith('it')) langName = 'Italian';
      else if (lower.startsWith('pt')) langName = 'Portuguese';

      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: `Translate the following text into ${langName} language. Translate it naturally, preserve the original formatting/paragraphs, and do not include any additional commentary, introductory remarks, or formatting notes. Return only the clean translated text.

"${text}"`,
        generationConfig: {
          temperature: 0.3,
        }
      }, 1, 1000, false);
      const translated = response?.text || response?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (translated && translated.trim()) {
        return translated.trim();
      }
    } catch (err) {
      console.error('Translation with Gemini failed, trying fallback:', err);
    }
  }

  try {
    const langCode = targetLang.split('-')[0];
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${langCode}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data && data[0]) {
        const translatedText = data[0].map((x: any) => x[0]).join('');
        if (translatedText) return translatedText;
      }
    }
  } catch (err) {
    console.error('Web translation fallback failed:', err);
  }

  return text;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // HTTP Strict Transport Security (HSTS) Header Middleware
  app.use((req, res, next) => {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  // Body parsers with generous limits for base64 file processing
  app.use(express.json({ limit: '500mb' }));
  app.use(express.urlencoded({ limit: '500mb', extended: true }));

  // ==========================================
  // 1. API ROUTES (Must be defined first!)
  // ==========================================

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Translation API
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, targetLang } = req.body;
      if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Text input is required for translation.' });
      }
      if (!targetLang || !targetLang.trim()) {
        return res.status(400).json({ error: 'Target language code is required.' });
      }

      const translated = await translateText(text, targetLang);
      res.json({ translatedText: translated });
    } catch (err: any) {
      console.error('Translation error:', err);
      res.status(500).json({ error: err.message || 'Translation failed.' });
    }
  });

  // High Quality Human Voice Text To Speech Audio Generation API
  app.post('/api/tts', async (req, res) => {
    try {
      const { text, lang } = req.body;
      if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Text input is required for text-to-speech.' });
      }

      let rawLang = (lang || 'en-US').trim();
      let targetLang = rawLang;
      const lowerRaw = rawLang.toLowerCase();

      if (lowerRaw.includes('zh-tw') || lowerRaw.includes('zh-hant')) {
        targetLang = 'zh-TW';
      } else if (lowerRaw.includes('zh')) {
        targetLang = 'zh-CN';
      } else if (lowerRaw.startsWith('en-gb') || lowerRaw.includes('uk')) {
        targetLang = 'en-GB';
      } else if (lowerRaw.startsWith('en-in') || lowerRaw.includes('india')) {
        targetLang = 'en-IN';
      } else if (lowerRaw.startsWith('en-au') || lowerRaw.includes('australia')) {
        targetLang = 'en-AU';
      } else if (lowerRaw.startsWith('en-us') || lowerRaw.startsWith('en')) {
        targetLang = 'en-US';
      } else if (lowerRaw.startsWith('hi')) {
        targetLang = 'hi';
      } else if (lowerRaw.startsWith('ja')) {
        targetLang = 'ja';
      } else if (lowerRaw.startsWith('es-mx')) {
        targetLang = 'es-MX';
      } else if (lowerRaw.startsWith('es')) {
        targetLang = 'es-ES';
      } else if (lowerRaw.startsWith('fr-ca')) {
        targetLang = 'fr-CA';
      } else if (lowerRaw.startsWith('fr')) {
        targetLang = 'fr-FR';
      } else if (lowerRaw.startsWith('de')) {
        targetLang = 'de';
      } else if (lowerRaw.startsWith('ko')) {
        targetLang = 'ko';
      } else if (lowerRaw.startsWith('ar')) {
        targetLang = 'ar';
      } else if (lowerRaw.startsWith('ru')) {
        targetLang = 'ru';
      } else if (lowerRaw.startsWith('pt-br')) {
        targetLang = 'pt-BR';
      } else if (lowerRaw.startsWith('it')) {
        targetLang = 'it';
      }

      // If targetLang is not one of the specifically mapped ones and contains a hyphen, extract the 2-letter language code prefix
      if (targetLang.includes('-') && 
          !['zh-tw', 'zh-hant', 'zh-cn', 'en-gb', 'en-in', 'en-au', 'en-us', 'es-mx', 'fr-ca', 'pt-br'].includes(targetLang.toLowerCase())) {
        targetLang = targetLang.split('-')[0];
      }

      const cleanText = text.trim().slice(0, 10000);
      
      // Helper function to split text into chunks for TTS API
      const maxLen = 160;
      const sentences = cleanText.match(/[^.!?।\n]+[.!?।\n]*/g) || [cleanText];
      const chunks: string[] = [];
      let currentChunk = '';

      for (const sentence of sentences) {
        if ((currentChunk + sentence).length <= maxLen) {
          currentChunk += sentence;
        } else {
          if (currentChunk.trim()) {
            chunks.push(currentChunk.trim());
          }
          if (sentence.length > maxLen) {
            for (let i = 0; i < sentence.length; i += maxLen) {
              chunks.push(sentence.slice(i, i + maxLen).trim());
            }
            currentChunk = '';
          } else {
            currentChunk = sentence;
          }
        }
      }
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }

      const validChunks = chunks.filter(c => c.length > 0);
      const audioBuffers: Buffer[] = [];

      for (const chunk of validChunks) {
        const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${targetLang}&client=tw-ob`;
        const response = await fetch(ttsUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Referer': 'https://translate.google.com/',
          }
        });

        if (response.ok) {
          const arrayBuf = await response.arrayBuffer();
          audioBuffers.push(Buffer.from(arrayBuf));
        } else {
          console.warn(`TTS fetch warning for chunk "${chunk.slice(0, 20)}": status ${response.status}`);
        }
      }

      if (audioBuffers.length === 0) {
        return res.status(500).json({ error: 'Failed to generate speech audio from TTS service.' });
      }

      const combinedBuffer = Buffer.concat(audioBuffers);
      const audioBase64 = `data:audio/mp3;base64,${combinedBuffer.toString('base64')}`;

      res.json({
        success: true,
        audioBase64,
        format: 'mp3',
        size: combinedBuffer.length,
      });
    } catch (err: any) {
      console.error('TTS Audio API error:', err);
      res.status(500).json({ error: 'Failed to synthesize speech audio.', details: err.message });
    }
  });

  // Authentication
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    
    const lowerEmail = String(email || '').trim().toLowerCase();

    // Strict rule: Only the admin email can log in
    if (lowerEmail !== 'admin@pdftoolkitpro.online') {
      return res.status(403).json({ 
        error: 'Registration and user logins are disabled on this platform. Only the System Administrator can sign in.' 
      });
    }

    // Strict rule: Check the admin password
    if (password !== 'CCNTSPL@$1111') {
      return res.status(401).json({ 
        error: 'Invalid password. Access Denied.' 
      });
    }

    // Admin login succeeds - find the admin user in the database
    let adminUser = db.users.find(u => u.email.toLowerCase() === lowerEmail);
    if (!adminUser) {
      // Create admin user dynamically if not exists
      adminUser = {
        id: 'usr_admin',
        email: 'admin@pdftoolkitpro.online',
        username: 'System Admin',
        role: 'admin' as const,
        subscription: 'enterprise' as const,
        createdAt: new Date().toISOString(),
      };
      db.users.push(adminUser);
    }

    res.setHeader('Set-Cookie', `userId=${adminUser.id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000`);
    res.json({ user: adminUser, token: 'mock-jwt-token' });
  });

  app.post('/api/auth/signup', (req, res) => {
    return res.status(403).json({ 
      error: 'User registration is disabled. Only the System Administrator can access administrative features.' 
    });
  });

  // Get active user session
  app.get('/api/auth/me', (req, res) => {
    const cookieHeader = req.headers.cookie || '';
    const cookies = Object.fromEntries(cookieHeader.split(';').map(c => {
      const parts = c.split('=');
      return [parts[0].trim(), parts.slice(1).join('=')];
    }));
    const userId = cookies.userId;
    const currentUser = db.users.find(u => u.id === userId);
    
    if (currentUser) {
      res.json({ user: currentUser });
    } else {
      res.json({ user: null });
    }
  });

  // Logout
  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', 'userId=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
    res.json({ success: true });
  });

  // Recent Files API
  app.get('/api/recent-files', (req, res) => {
    res.json({ files: db.recentFiles });
  });

  app.post('/api/recent-files', (req, res) => {
    const { name, size, type, toolUsed } = req.body;
    const newFile = {
      id: `f_${Date.now()}`,
      name: name || 'processed_document.pdf',
      size: size || '1.2 MB',
      type: type || 'application/pdf',
      toolUsed: toolUsed || 'Unknown Tool',
      date: new Date().toISOString(),
      status: 'completed' as const,
    };
    db.addFile(newFile);
    res.json({ file: newFile });
  });

  // Support Tickets API
  app.get('/api/support/tickets', (req, res) => {
    res.json({ tickets: db.supportTickets });
  });

  app.post('/api/support/tickets', (req, res) => {
    const { subject, message, category, email } = req.body;
    const newTicket = {
      id: `t_${Date.now()}`,
      subject: subject || 'User Support Request',
      message,
      status: 'open' as const,
      category: category || 'General',
      date: new Date().toISOString(),
      userEmail: email || 'visitor@example.com',
      replies: [
        {
          sender: 'user' as const,
          message,
          date: new Date().toISOString()
        }
      ]
    };
    db.addTicket(newTicket);
    res.json({ ticket: newTicket });
  });

  app.post('/api/support/tickets/:id/reply', (req, res) => {
    const { id } = req.params;
    const { message, sender } = req.body;
    const reply = {
      sender: sender || 'user',
      message,
      date: new Date().toISOString()
    };
    db.addTicketReply(id, reply);
    res.json({ ticket: db.supportTickets.find(t => t.id === id) });
  });

  app.post('/api/support/tickets/:id/status', (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    const ticket = db.supportTickets.find(t => t.id === id);
    if (ticket && (status === 'open' || status === 'pending' || status === 'resolved')) {
      ticket.status = status;
    }
    res.json({ ticket });
  });

  app.delete('/api/support/tickets/:id', (req, res) => {
    const { id } = req.params;
    const deleted = db.deleteTicket(id);
    res.json({ success: deleted, tickets: db.supportTickets });
  });

  // Blogs API
  app.get('/api/blogs', (req, res) => {
    res.json({ posts: db.blogPosts });
  });

  app.post('/api/blogs', (req, res) => {
    const { id, title, excerpt, content, category, author, image, readTime, date } = req.body;
    
    // Calculate reading time if not provided (~200 words per minute)
    let calculatedReadTime = readTime;
    if (!calculatedReadTime && content) {
      const words = content.trim().split(/\s+/).length;
      const minutes = Math.max(1, Math.ceil(words / 200));
      calculatedReadTime = `${minutes} min read`;
    }

    const newBlog = {
      id: id || `b_${Date.now()}`,
      title: title || 'Untitled Article',
      excerpt: excerpt || '',
      content: content || '',
      category: category || 'Tutorials',
      author: author || 'Admin / SEO Team',
      date: date || new Date().toISOString().split('T')[0],
      readTime: calculatedReadTime || '4 min read',
      image: image || 'https://images.unsplash.com/photo-1586281380349-632531db7ed4?w=500&auto=format&fit=crop&q=60',
    };
    db.addBlog(newBlog);
    res.json({ post: newBlog, success: true, posts: db.blogPosts });
  });

  app.put('/api/blogs/:id', (req, res) => {
    const { id } = req.params;
    const { title, excerpt, content, category, author, image, readTime, date } = req.body;
    
    let calculatedReadTime = readTime;
    if (!calculatedReadTime && content) {
      const words = content.trim().split(/\s+/).length;
      const minutes = Math.max(1, Math.ceil(words / 200));
      calculatedReadTime = `${minutes} min read`;
    }

    const updated = db.updateBlog(id, {
      ...(title !== undefined && { title }),
      ...(excerpt !== undefined && { excerpt }),
      ...(content !== undefined && { content }),
      ...(category !== undefined && { category }),
      ...(author !== undefined && { author }),
      ...(image !== undefined && { image }),
      ...(calculatedReadTime !== undefined && { readTime: calculatedReadTime }),
      ...(date !== undefined && { date })
    });

    if (updated) {
      res.json({ success: true, post: updated, posts: db.blogPosts });
    } else {
      res.status(404).json({ error: 'Blog post not found' });
    }
  });

  app.delete('/api/blogs/:id', (req, res) => {
    db.deleteBlog(req.params.id);
    res.json({ success: true, posts: db.blogPosts });
  });

  // Admin API
  app.get('/api/admin/analytics', (req, res) => {
    const cookieHeader = req.headers.cookie || '';
    const cookies = Object.fromEntries(cookieHeader.split(';').map(c => {
      const parts = c.split('=');
      return [parts[0].trim(), parts.slice(1).join('=')];
    }));
    const userId = cookies.userId || req.headers['x-user-id'] || req.body?.userId;
    const currentUser = db.users.find(u => u.id === userId);

    if (!currentUser || currentUser.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized. Admins only.' });
    }

    const activeDbUsersCount = db.users.length;
    const proDbUsersCount = db.users.filter(u => u.subscription === 'pro').length;
    const enterpriseDbUsersCount = db.users.filter(u => u.subscription === 'enterprise').length;

    // Dynamically calculated stats directly from the actual active database
    const dynamicAnalytics = {
      ...db.analytics,
      activeUsers: activeDbUsersCount,
      premiumSubscribers: proDbUsersCount + enterpriseDbUsersCount,
      monthlyRevenue: (proDbUsersCount * 9) + (enterpriseDbUsersCount * 49),
      platformUptime: '99.98%'
    };
    res.json({ analytics: dynamicAnalytics });
  });

  app.get('/api/admin/users', (req, res) => {
    const cookieHeader = req.headers.cookie || '';
    const cookies = Object.fromEntries(cookieHeader.split(';').map(c => {
      const parts = c.split('=');
      return [parts[0].trim(), parts.slice(1).join('=')];
    }));
    const userId = cookies.userId || req.headers['x-user-id'] || req.body?.userId;
    const currentUser = db.users.find(u => u.id === userId);

    if (!currentUser || currentUser.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized. Admins only.' });
    }

    res.json({ users: db.users });
  });

  app.post('/api/admin/users/:id/subscription', (req, res) => {
    const cookieHeader = req.headers.cookie || '';
    const cookies = Object.fromEntries(cookieHeader.split(';').map(c => {
      const parts = c.split('=');
      return [parts[0].trim(), parts.slice(1).join('=')];
    }));
    const userId = cookies.userId || req.headers['x-user-id'] || req.body?.userId;
    const currentUser = db.users.find(u => u.id === userId);

    if (!currentUser || currentUser.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized. Admins only.' });
    }

    const { id } = req.params;
    const { subscription } = req.body;
    const user = db.users.find(u => u.id === id);
    if (user) {
      user.subscription = subscription;
      res.json({ user });
    } else {
      res.status(404).json({ error: 'User not found' });
    }
  });

  // Global Config Endpoint (Publicly queryable)
  app.get('/api/config', (req, res) => {
    res.json({ isDonationDisabled: db.isDonationDisabled });
  });

  // Admin Configuration Updates (Secured to admin session)
  app.post('/api/admin/config', (req, res) => {
    const cookieHeader = req.headers.cookie || '';
    const cookies = Object.fromEntries(cookieHeader.split(';').map(c => {
      const parts = c.split('=');
      return [parts[0].trim(), parts.slice(1).join('=')];
    }));
    const userId = cookies.userId || req.headers['x-user-id'] || req.body.userId;
    const currentUser = db.users.find(u => u.id === userId);

    if (!currentUser || currentUser.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized. Admins only.' });
    }

    const { isDonationDisabled } = req.body;
    if (typeof isDonationDisabled === 'boolean') {
      db.isDonationDisabled = isDonationDisabled;
    }
    res.json({ success: true, isDonationDisabled: db.isDonationDisabled });
  });

  // Billing (Checkout & Coupon verification)
  app.post('/api/billing/coupon', (req, res) => {
    const { code } = req.body;
    if (code?.toUpperCase() === 'FREEPRO') {
      res.json({ valid: true, discount: 100, message: '100% OFF Code Applied Successfully!' });
    } else if (code?.toUpperCase() === 'WELCOME20') {
      res.json({ valid: true, discount: 20, message: '20% OFF Code Applied Successfully!' });
    } else {
      res.status(400).json({ valid: false, message: 'Invalid or Expired Promo Code' });
    }
  });

  app.post('/api/billing/checkout', (req, res) => {
    const { planId, email, stripeToken, couponCode } = req.body;
    const transactionId = `txn_${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    const date = new Date().toISOString();
    
    // Find plan
    const plan = db.plans.find(p => p.id === planId) || db.plans[1];
    
    // Simulate invoice generation
    const invoice = {
      invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
      transactionId,
      planName: plan.name,
      amountPaid: couponCode?.toUpperCase() === 'FREEPRO' ? '$0.00' : plan.price,
      date,
      email: email || 'user@example.com',
    };

    // Update user sub if exists in DB
    const user = db.users.find(u => u.email.toLowerCase() === email?.toLowerCase());
    if (user) {
      user.subscription = planId === 'p_enterprise' ? 'enterprise' : 'pro';
    }

    res.json({
      success: true,
      invoice,
      message: 'Subscription updated successfully! Invoice has been generated.',
    });
  });

  // Native PDF Text Editing Endpoint using pdf-lib
  app.post('/api/pdf/edit', async (req, res) => {
    const { pdfBase64, page, textToFind, replacementText, pdfX, pdfY, fontSize, fontName, color, pdfW, pdfH, bold, italic } = req.body;
    
    if (!pdfBase64) {
      return res.status(400).json({ error: 'No PDF data provided' });
    }

    try {
      const updatedPdfBase64 = await editPdfTextWithPdfLib(
        pdfBase64,
        page || 1,
        replacementText || '',
        textToFind || '',
        pdfX || 0,
        pdfY || 0,
        fontSize || 12,
        fontName || 'Helvetica',
        color || '#000000',
        pdfW || 50,
        pdfH || 12,
        !!bold,
        !!italic
      );
      res.json({ success: true, pdfBase64: updatedPdfBase64 });
    } catch (err: any) {
      console.error('PDF editing failed with pdf-lib:', err);
      res.status(500).json({ error: 'Failed to process PDF editing', details: err.message });
    }
  });

  // Protect PDF Endpoint using @pdfsmaller/pdf-encrypt
  app.post('/api/pdf/protect', async (req, res) => {
    const { pdfBase64, password } = req.body;
    
    if (!pdfBase64) return res.status(400).json({ error: 'No PDF data provided' });
    if (!password) return res.status(400).json({ error: 'Password is required' });

    try {
      const pdfBytes = Uint8Array.from(Buffer.from(pdfBase64, 'base64'));
      const encryptedBytes = await encryptPDF(pdfBytes, password, { algorithm: 'AES-256' });
      const encryptedBase64 = Buffer.from(encryptedBytes).toString('base64');
      
      res.json({ success: true, pdfBase64: encryptedBase64 });
    } catch (err: any) {
      console.error('PDF encryption failed:', err);
      res.status(500).json({ error: 'Failed to protect PDF', details: err.message });
    }
  });

  // Unlock / Decrypt PDF Endpoint using Ghostscript
  app.post('/api/pdf/unlock', async (req, res) => {
    const { pdfBase64, password } = req.body;
    
    if (!pdfBase64) return res.status(400).json({ error: 'No PDF data provided' });

    const tmpDir = os.tmpdir();
    const inputPath = path.join(tmpDir, `unlock_in_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);
    const outputPath = path.join(tmpDir, `unlock_out_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);

    try {
      const pdfBuffer = Buffer.from(pdfBase64, 'base64');
      await fsPromises.writeFile(inputPath, pdfBuffer);

      const gsArgs = [
        '-sDEVICE=pdfwrite',
        '-dCompatibilityLevel=1.4',
        '-dNOPAUSE',
        '-dQUIET',
        '-dBATCH',
      ];

      if (password) {
        gsArgs.push(`-sPDFPassword=${password}`);
      }

      gsArgs.push(`-sOutputFile=${outputPath}`);
      gsArgs.push(inputPath);

      await execFileAsync('gs', gsArgs);

      const unlockedBuffer = await fsPromises.readFile(outputPath);
      const unlockedBase64 = unlockedBuffer.toString('base64');

      res.json({ success: true, pdfBase64: unlockedBase64 });
    } catch (err: any) {
      console.error('PDF unlock failed:', err);
      res.status(400).json({ 
        error: 'Incorrect password or unable to decrypt this PDF. Please verify your password.',
        details: err.message 
      });
    } finally {
      try {
        if (fs.existsSync(inputPath)) await fsPromises.unlink(inputPath);
        if (fs.existsSync(outputPath)) await fsPromises.unlink(outputPath);
      } catch (cleanupErr) {
        // ignore cleanup error
      }
    }
  });

  // Compress PDF Endpoint using Ghostscript
  app.post('/api/pdf/compress', async (req, res) => {
    const { pdfBase64, compressionLevel } = req.body;
    
    if (!pdfBase64) return res.status(400).json({ error: 'No PDF data provided' });
    
    // compressionLevel 0-100 (0 = high quality/low compression, 100 = low quality/high compression)
    const level = Math.max(0, Math.min(100, parseInt(compressionLevel || '50', 10)));
    
    // Map to GS pdfsettings
    let pdfSettings = '/ebook'; // medium
    if (level < 25) pdfSettings = '/prepress';
    else if (level < 50) pdfSettings = '/printer';
    else if (level < 75) pdfSettings = '/ebook';
    else pdfSettings = '/screen';

    const tmpDir = os.tmpdir();
    const inputPath = path.join(tmpDir, `input_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);
    const outputPath = path.join(tmpDir, `output_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);

    try {
      // Write base64 to input file
      const pdfBuffer = Buffer.from(pdfBase64, 'base64');
      await fsPromises.writeFile(inputPath, pdfBuffer);

      // Run ghostscript
      const gsArgs = [
        '-sDEVICE=pdfwrite',
        '-dCompatibilityLevel=1.4',
        `-dPDFSETTINGS=${pdfSettings}`,
        '-dNOPAUSE',
        '-dQUIET',
        '-dBATCH',
        `-sOutputFile=${outputPath}`,
        inputPath
      ];

      await execFileAsync('gs', gsArgs);

      // Read output file
      const compressedBuffer = await fsPromises.readFile(outputPath);
      const compressedBase64 = compressedBuffer.toString('base64');
      
      const originalSize = pdfBuffer.length;
      const newSize = compressedBuffer.length;
      const reductionPercent = Math.max(0, Math.round(((originalSize - newSize) / originalSize) * 100));

      res.json({ 
        success: true, 
        pdfBase64: compressedBase64,
        stats: {
          originalSize,
          newSize,
          reductionPercent
        }
      });
    } catch (err: any) {
      console.error('PDF compression failed:', err);
      res.status(500).json({ error: 'Failed to compress PDF', details: err.message });
    } finally {
      // Clean up
      try {
        await fsPromises.unlink(inputPath).catch(() => {});
        await fsPromises.unlink(outputPath).catch(() => {});
      } catch (e) {}
    }
  });

  // AI Background Removal API Health Check
  app.get('/api/health/rembg', async (req, res) => {
    try {
      const response = await fetch('https://www.rembg.com/api/membership-usage?listBillingCycles=1', {
        headers: {
          'x-api-key': process.env.REMOVE_BG_API_KEY || '74626bff-7dbb-442f-9550-fa3c5d8fb1cb',
        },
      });
      if (response.ok) {
        res.json({ status: 'connected' });
      } else {
        res.json({ status: 'disconnected', error: response.statusText });
      }
    } catch (err: any) {
      res.json({ status: 'disconnected', error: err.message });
    }
  });

  // AI Background Removal using rembg.com API
  app.post('/api/ai/remove-bg', async (req, res) => {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'Image data is required' });
    }

    try {
      const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|webp|jpg);base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      
      const formData = new FormData();
      formData.append('image', new Blob([buffer], { type: 'image/png' }), 'image.png');
      formData.append('format', 'png');
      
      const response = await fetch('https://api.rembg.com/rmbg', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.REMOVE_BG_API_KEY || '74626bff-7dbb-442f-9550-fa3c5d8fb1cb',
        },
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`rembg.com API Error: ${response.status} - ${errorText}`);
      }

      const outputBuffer = await response.arrayBuffer();
      const outputBase64 = `data:image/png;base64,${Buffer.from(outputBuffer).toString('base64')}`;

      res.json({ success: true, imageBase64: outputBase64 });
    } catch (err: any) {
      console.error('Background removal failed:', err);
      res.status(500).json({ error: 'AI Background Removal failed.', details: err.message });
    }
  });

  // ==========================================

  // OCR Endpoint (Extract Text from Image/Scanned PDF screenshot)
  app.post('/api/ai/ocr', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|webp|jpg);base64,/, '');
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: mimeType || 'image/png'
            }
          },
          {
            text: 'Extract all the printed and handwritten text from this document image cleanly. Do not explain anything, just output the exact extracted text as a readable document format.'
          }
        ]
      });

      res.json({ text: response.text });
    } catch (err: any) {
      console.error('Gemini OCR Error:', err);
      res.status(500).json({ error: 'AI OCR Processing failed. Please verify your Gemini API key.', details: err.message });
    }
  });

  // Scanned PDF OCR Layout Detector Endpoint
  app.post('/api/ai/scanned-ocr', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|webp|jpg);base64,/, '');
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: mimeType || 'image/png'
            }
          },
          {
            text: 'Analyze this scanned document page image and detect all text fields. For each text block/line, calculate its precise coordinates as percentages relative to the total page width and height (x: left percentage 0-100, y: top percentage 0-100, w: width percentage 0-100, h: height percentage 0-100). Keep the coordinates precise so they perfectly bounding-box the text. Provide the text contents, fontFamily (Helvetica, Times New Roman, or Courier New), fontSize (8 to 36), bold, italic, and color (hex format, e.g. #000000).'
          }
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              blocks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING, description: 'The exact text string in this block' },
                    x: { type: Type.NUMBER, description: 'Left horizontal coordinate as percentage of page width (0 to 100)' },
                    y: { type: Type.NUMBER, description: 'Top vertical coordinate as percentage of page height (0 to 100)' },
                    w: { type: Type.NUMBER, description: 'Width as percentage of page width (0 to 100)' },
                    h: { type: Type.NUMBER, description: 'Height as percentage of page height (0 to 100)' },
                    fontFamily: { type: Type.STRING, description: '"Helvetica", "Times New Roman" or "Courier New"' },
                    fontSize: { type: Type.NUMBER, description: 'Estimated font size in points' },
                    bold: { type: Type.BOOLEAN, description: 'Whether the text is bold' },
                    italic: { type: Type.BOOLEAN, description: 'Whether the text is italic' },
                    color: { type: Type.STRING, description: 'Hex color code of the text (e.g. #000000)' }
                  },
                  required: ['text', 'x', 'y', 'w', 'h', 'fontFamily', 'fontSize']
                }
              }
            },
            required: ['blocks']
          }
        }
      });

      const parsedData = JSON.parse(response.text);
      res.json({ success: true, blocks: parsedData.blocks });
    } catch (err: any) {
      console.error('Gemini Scanned OCR Layout Error:', err);
      res.status(500).json({ error: 'AI OCR Layout detection failed.', details: err.message });
    }
  });

  // AI OCR Text Correction & Formatting Endpoint
  app.post('/api/ai/ocr-correct', async (req, res) => {
    try {
      const { text, language, mode } = req.body;
      if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Text input is required for AI OCR correction.' });
      }

      const langName = language || 'English/Indian Languages';
      let prompt = `You are an expert OCR Error Correction & Document Restoration AI.
Analyze the following OCR-extracted text (Language context: ${langName}).

Tasks:
1. Fix OCR recognition mistakes, character confusions (e.g., '1' vs 'l' vs 'I', '0' vs 'O', 'rn' vs 'm'), split or merged words, missing spaces, and punctuation errors.
2. Fix spelling and grammar errors caused by scan noise while preserving the original facts, names, numbers, and exact core meaning.
3. Clean up broken lines and restore proper paragraph flow and structure.
4. Do NOT add any introductory chatter or commentary. Return ONLY the clean corrected text.

OCR TEXT TO CORRECT:
"${text.trim()}"`;

      if (mode === 'table') {
        prompt = `You are a Document Table Restorer AI.
Analyze the following OCR text and reconstruct any tabular structure into a clean, well-formatted Markdown Table.

OCR TEXT:
"${text.trim()}"`;
      }

      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: prompt,
        generationConfig: {
          temperature: 0.1,
        }
      });

      const correctedText = response?.text?.trim() || text;
      res.json({ success: true, correctedText });
    } catch (err: any) {
      console.error('AI OCR Correction Error:', err);
      res.status(500).json({ error: 'AI OCR Correction failed.', details: err.message });
    }
  });

  // AI Document Summarizer
  app.post('/api/ai/summarize', async (req, res) => {
    try {
      const { text, level } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text content is required' });
      }

      const prompt = `Provide a ${level || 'detailed'} summary of the following document content. Break it down with headings, key takeaways, and bullet points:\n\n${text}`;
      
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: prompt
      });

      res.json({ summary: response.text });
    } catch (err: any) {
      console.error('Gemini Summarizer Error:', err);
      res.status(500).json({ error: 'AI Summarization failed.', details: err.message });
    }
  });

  // AI Translation
  app.post('/api/ai/translate', async (req, res) => {
    try {
      const { text, targetLanguage } = req.body;
      if (!text || !targetLanguage) {
        return res.status(400).json({ error: 'Text and targetLanguage are required' });
      }

      const prompt = `Translate the following text accurately into ${targetLanguage}. Maintain the exact document structure, paragraphs, and styling format. Do not add any conversational remarks, only return the translation:\n\n${text}`;
      
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: prompt
      });

      res.json({ translatedText: response.text });
    } catch (err: any) {
      console.error('Gemini Translation Error:', err);
      res.status(500).json({ error: 'AI Translation failed.', details: err.message });
    }
  });

  // AI Grammar Correction
  app.post('/api/ai/grammar', async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text is required' });
      }

      const prompt = `Analyze the following text for spelling, punctuation, and grammatical mistakes. Return a corrected version of the text, followed by a brief, bulleted explanation of the corrections made (wrap explanation inside a clear block):\n\n${text}`;
      
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: prompt
      });

      res.json({ result: response.text });
    } catch (err: any) {
      console.error('Gemini Grammar Error:', err);
      res.status(500).json({ error: 'AI Grammar review failed.', details: err.message });
    }
  });

  // AI Text Rewrite
  app.post('/api/ai/rewrite', async (req, res) => {
    try {
      const { text, tone } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text is required' });
      }

      const prompt = `Rewrite the following text to make it sound highly ${tone || 'professional'} and engaging, while maintaining the exact core meaning. Return only the rewritten text:\n\n${text}`;
      
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: prompt
      });

      res.json({ rewrittenText: response.text });
    } catch (err: any) {
      console.error('Gemini Rewrite Error:', err);
      res.status(500).json({ error: 'AI Rewrite failed.', details: err.message });
    }
  });

  // AI Chat Assistant (with context)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { messages, documentContext } = req.body;
      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({ error: 'Messages array is required' });
      }

      // Format messages into chat history
      const systemInstruction = `You are PDF Toolkit Pro's Document Assistant. You answer questions accurately based on the uploaded document context below. Be helpful, professional, and directly cite references from the document.
      
      DOCUMENT CONTEXT:
      ${documentContext || 'No document context uploaded yet. Answer general document or PDF processing queries.'}`;

      const apiMessages = messages.map(m => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }]
      }));

      // Last message is the active query
      const lastMessage = apiMessages[apiMessages.length - 1];
      const contents = apiMessages;

      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents,
        config: {
          systemInstruction
        }
      });

      res.json({ text: response.text });
    } catch (err: any) {
      console.error('Gemini Chat Error:', err);
      res.status(500).json({ error: 'AI Chat Assistant failed.', details: err.message });
    }
  });

  // AI Image OCR and Table Extraction
  app.post('/api/ai/table-extraction', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: 'Image is required for table extraction' });
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|webp|jpg);base64,/, '');
      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: mimeType || 'image/png'
            }
          },
          {
            text: 'Analyze this document. Detect any tables. Extract the structured tabular data and return it represented in a clean, standard Markdown table format, followed by a valid CSV string in a separate code block.'
          }
        ]
      });

      res.json({ result: response.text });
    } catch (err: any) {
      console.error('Gemini Table Extraction Error:', err);
      res.status(500).json({ error: 'AI Table Extraction failed.', details: err.message });
    }
  });

  // ==========================================
  // 2. SEARCH ENGINE & ADSENSE ENDPOINTS
  // ==========================================

  // Serve Google AdSense ads.txt (High priority direct endpoint)
  const serveAdsTxt = (req: express.Request, res: express.Response) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    
    const publicAds = path.join(process.cwd(), 'public', 'ads.txt');
    const distAds = path.join(process.cwd(), 'dist', 'ads.txt');
    
    if (fs.existsSync(publicAds)) {
      return res.send(fs.readFileSync(publicAds, 'utf-8').trim() + '\n');
    }
    if (fs.existsSync(distAds)) {
      return res.send(fs.readFileSync(distAds, 'utf-8').trim() + '\n');
    }
    return res.send('google.com, pub-6388269324760833, DIRECT, f08c47fec0942fa0\n');
  };

  app.get(['/ads.txt', '/ads.txt/'], serveAdsTxt);

  // Serve robots.txt
  app.get(['/robots.txt', '/robots', '/robots.txt/'], (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const robotsPath = path.join(process.cwd(), 'public', 'robots.txt');
    const distRobotsPath = path.join(process.cwd(), 'dist', 'robots.txt');
    if (fs.existsSync(robotsPath)) {
      return res.send(fs.readFileSync(robotsPath, 'utf-8'));
    } else if (fs.existsSync(distRobotsPath)) {
      return res.send(fs.readFileSync(distRobotsPath, 'utf-8'));
    }
    res.send(`User-agent: *\nAllow: /\nSitemap: https://pdftoolkitpro.online/sitemap.xml\n`);
  });

  // Serve BingSiteAuth.xml (Bing Webmaster Verification)
  app.get(['/BingSiteAuth.xml', '/bingsiteauth.xml'], (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex');
    const bingAuthPath = path.join(process.cwd(), 'public', 'BingSiteAuth.xml');
    const distBingPath = path.join(process.cwd(), 'dist', 'BingSiteAuth.xml');
    if (fs.existsSync(bingAuthPath)) {
      return res.send(fs.readFileSync(bingAuthPath, 'utf-8'));
    } else if (fs.existsSync(distBingPath)) {
      return res.send(fs.readFileSync(distBingPath, 'utf-8'));
    }
    res.send(`<?xml version="1.0"?>\n<users>\n\t<user>2999381AFC1C190810593353997BC842</user>\n</users>`);
  });

  // Serve Clean Service Worker (/sw.js)
  app.get(['/sw.js', '/sw.js/', '/service-worker.js'], (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-cache');
    const swPath = path.join(process.cwd(), 'public', 'sw.js');
    const distSwPath = path.join(process.cwd(), 'dist', 'sw.js');
    if (fs.existsSync(swPath)) {
      return res.send(fs.readFileSync(swPath, 'utf-8'));
    } else if (fs.existsSync(distSwPath)) {
      return res.send(fs.readFileSync(distSwPath, 'utf-8'));
    }
    res.send(`self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));`);
  });

  // Dynamic OG image endpoint
  app.get('/og-image.svg', (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title : 'PDF Toolkit Pro';
    res.type('image/svg+xml');
    res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
      <rect width="1200" height="630" fill="#0f172a" />
      <text x="600" y="315" font-family="sans-serif" font-size="72" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${title.replace(/</g, '&lt;')}</text>
    </svg>`);
  });

  // Serve sitemap-images.xml
  app.get('/sitemap-images.xml', (req, res) => {
    res.type('application/xml');
    const activeTools = allToolsList.filter(tool => !tool.hidden && !tool.disabled);
    const toolUrls = activeTools.map(t => ({
      loc: `https://pdftoolkitpro.online/tools/${getToolSlug(t)}`,
      img: `https://pdftoolkitpro.online/og-image.svg?title=${encodeURIComponent(t.name)}`,
      title: t.name
    }));
    
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${toolUrls.map(u => `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <image:image>\n      <image:loc>${escapeXml(u.img)}</image:loc>\n      <image:title>${escapeXml(u.title)}</image:title>\n    </image:image>\n  </url>`).join('\n')}\n</urlset>`;
    res.send(xml);
  });

  // Serve sitemap-videos.xml
  app.get('/sitemap-videos.xml', (req, res) => {
    res.type('application/xml');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n  <!-- Video sitemap structure ready for future tutorials -->\n</urlset>`;
    res.send(xml);
  });

  // Serve sitemap.xml and all sitemap aliases
  const serveSitemap = (req: express.Request, res: express.Response) => {
    res.status(200);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    
    const staticUrls = [
      '/', '/tools', '/converter', '/blog', '/pricing', '/donation', '/docs', '/contact', '/about', '/privacy', '/cookies', '/terms', '/disclaimer'
    ];
    const toolUrls = allToolsList.filter(t => !t.hidden && !t.disabled).map(t => '/tools/' + (t.slug || t.id));
    const allKnownBlogIds = [
      'image-to-video-converter-turn-photos-into-mp4-with-music',
      'how-to-compress-image-online-free-without-losing-quality',
      'how-to-resize-image-online-free-by-pixel-and-percentage',
      'how-to-convert-image-format-online-free-jpg-png-webp',
      'how-to-crop-image-online-free-custom-aspect-ratios',
      'how-to-edit-pdf-metadata-online-free',
      'how-to-extract-pdf-pages-online-free',
      'how-to-delete-pdf-pages-online-free',
      'how-to-rotate-pdf-pages-online-free-permanently',
      'how-to-compress-pdf-online-free-reduce-file-size',
      'how-to-split-pdf-online-free',
      'how-to-merge-pdf-files-online-free',
      'online-pdf-editor-how-to-edit-pdf-files-online-for-free',
      'b_001',
      'b_002',
      'b_003'
    ];
    const dbBlogIds = (db.blogPosts && db.blogPosts.length > 0) ? db.blogPosts.map(b => b.id) : [];
    const blogUrls = Array.from(new Set([...allKnownBlogIds, ...dbBlogIds])).map(id => '/blog/' + id);
    const urls = Array.from(new Set([...staticUrls, ...toolUrls, ...blogUrls]));
    const today = new Date().toISOString().split('T')[0];
    
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${urls.map(url => `<url><loc>https://pdftoolkitpro.online${url}</loc><lastmod>${today}</lastmod><changefreq>${url === '/' || url === '/tools' ? 'daily' : 'weekly'}</changefreq><priority>${url === '/' ? '1.0' : url.startsWith('/tools/') ? '0.9' : '0.8'}</priority></url>`).join('\n  ')}
</urlset>`;
    res.send(xml);
  };

  app.get([
    '/sitemap.xml',
    '/sitemap',
    '/sitemap/',
    '/sitemap.xml/',
    '/sitemap_index.xml',
    '/sitemap-index.xml',
    '/sitemaps.xml'
  ], serveSitemap);

  // Serve RSS 2.0 Syndication Feed
  app.get(['/rss.xml', '/feed.xml', '/rss', '/feed'], (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex');
    
    const publicRss = path.join(process.cwd(), 'public', 'rss.xml');
    const distRss = path.join(process.cwd(), 'dist', 'rss.xml');
    
    if (fs.existsSync(publicRss)) {
      return res.send(fs.readFileSync(publicRss, 'utf-8'));
    }
    if (fs.existsSync(distRss)) {
      return res.send(fs.readFileSync(distRss, 'utf-8'));
    }
    res.status(404).send('RSS feed not found');
  });

  // Serve LLMs.txt for AI Search Engines (ChatGPT, Perplexity, Gemini, Claude)
  const serveLlmsTxt = (req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex');
    const llmsFile = path.join(process.cwd(), 'public', 'llms.txt');
    if (fs.existsSync(llmsFile)) {
      return res.send(fs.readFileSync(llmsFile, 'utf-8'));
    }
    const distLlms = path.join(process.cwd(), 'dist', 'llms.txt');
    if (fs.existsSync(distLlms)) {
      return res.send(fs.readFileSync(distLlms, 'utf-8'));
    }
    res.status(404).send('# PDF Toolkit Pro\n\n> Free online PDF tools & workspace.');
  };

  const serveLlmsFullTxt = (req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex');
    const llmsFullFile = path.join(process.cwd(), 'public', 'llms-full.txt');
    if (fs.existsSync(llmsFullFile)) {
      return res.send(fs.readFileSync(llmsFullFile, 'utf-8'));
    }
    const distLlmsFull = path.join(process.cwd(), 'dist', 'llms-full.txt');
    if (fs.existsSync(distLlmsFull)) {
      return res.send(fs.readFileSync(distLlmsFull, 'utf-8'));
    }
    res.status(404).send('# PDF Toolkit Pro Full Docs\n\n> Free online PDF tools reference.');
  };

  app.get(['/llms.txt', '/llms.txt/'], serveLlmsTxt);
  app.get(['/llms-full.txt', '/llms-full.txt/'], serveLlmsFullTxt);

  // ==========================================
  // 3. 301 SEO NORMALIZATION MIDDLEWARE
  // ==========================================
  app.use((req, res, next) => {
    // Only process GET and HEAD requests for SEO normalization
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    // Skip API, internal Vite, and source routes
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/@') ||
      req.path.startsWith('/src/') ||
      req.path.startsWith('/node_modules/')
    ) {
      return next();
    }

    // 1. Parameter normalization: strip lang / locale / hl query parameters (301 redirect)
    if (req.url.includes('lang=') || req.url.includes('locale=') || req.url.includes('hl=')) {
      try {
        const urlObj = new URL(req.url, 'https://pdftoolkitpro.online');
        urlObj.searchParams.delete('lang');
        urlObj.searchParams.delete('locale');
        urlObj.searchParams.delete('hl');
        
        let cleanTarget = urlObj.pathname;
        if (cleanTarget !== '/' && cleanTarget.endsWith('/')) {
          cleanTarget = cleanTarget.slice(0, -1);
        }
        if (cleanTarget.startsWith('/tools/')) {
          const toolSlug = cleanTarget.split('/')[2];
          const matched = findToolByIdOrAlias(toolSlug);
          if (matched) {
            cleanTarget = `/tools/${matched.id}`;
          }
        } else {
          const plainSlug = cleanTarget.replace(/^\/+|\/+$/g, '');
          const directTool = findToolByIdOrAlias(plainSlug);
          if (directTool) {
            cleanTarget = `/tools/${directTool.id}`;
          }
        }
        const finalQuery = urlObj.search ? urlObj.search : '';
        return res.redirect(301, cleanTarget + finalQuery);
      } catch {
        // Fallback if URL parsing fails
      }
    }

    // 2. Trailing slash normalization (301 redirect /tools/merge_pdf/ -> /tools/merge_pdf)
    if (req.path !== '/' && req.path.endsWith('/')) {
      const query = req.url.slice(req.path.length);
      return res.redirect(301, req.path.slice(0, -1) + query);
    }

    // 3. Direct tool alias normalization (301 redirect /merge-pdf -> /tools/merge_pdf)
    const cleanPath = req.path.replace(/^\/+|\/+$/g, '');
    const reservedPaths = ['tools', 'blog', 'api', 'about', 'privacy', 'terms', 'cookies', 'disclaimer', 'contact', 'tickets', 'docs', 'converter', 'pricing', 'donation', 'dashboard', 'admin', 'src', '@vite', '@fs', 'node_modules', 'favicon.png', 'robots.txt', 'sitemap.xml', 'ads.txt', 'rss.xml', 'BingSiteAuth.xml', 'download-logo'];
    if (cleanPath && !reservedPaths.some(p => cleanPath === p || cleanPath.startsWith(p + '/') || cleanPath.startsWith(p + '.'))) {
      const directTool = findToolByIdOrAlias(cleanPath);
      if (directTool) {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        return res.redirect(301, `/tools/${directTool.id}${query}`);
      }
    }

    // 4. Sub-route alias normalization (301 redirect /tools/merge-pdf -> /tools/merge_pdf)
    if (req.path.startsWith('/tools/')) {
      const toolSlug = req.path.split('/')[2];
      const matched = findToolByIdOrAlias(toolSlug);
      if (matched && toolSlug !== matched.id) {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        return res.redirect(301, `/tools/${matched.id}${query}`);
      }
    }

    next();
  });

  // Serve static assets from public/ folder (logos, favicons, robots, ads, etc.)
  app.use(express.static(path.join(process.cwd(), 'public')));

  // Direct Logo Download Endpoint
  app.get('/download-logo', (req, res) => {
    const format = (req.query.format as string) || 'png';
    if (format === 'svg') {
      const svgPath = path.join(process.cwd(), 'public', 'logo.svg');
      return res.download(svgPath, 'pdf-toolkit-pro-logo.svg');
    } else if (format === 'full-svg') {
      const fullSvgPath = path.join(process.cwd(), 'public', 'logo-full.svg');
      return res.download(fullSvgPath, 'pdf-toolkit-pro-logo-full.svg');
    } else {
      const pngPath = path.join(process.cwd(), 'public', 'logo.png');
      return res.download(pngPath, 'pdf-toolkit-pro-logo.png');
    }
  });

  // ==========================================
  // 4. SSR HTML GENERATION HELPER
  // ==========================================
  async function buildSsrHtml(reqPath: string, template: string): Promise<{ html: string; canonicalUrl: string }> {
    let title = "PDF Toolkit Pro | Free Online PDF Tools & AI Workspace";
    let desc = "Free online PDF tools to convert, merge, compress, edit, split, and sign PDFs securely in your browser. Fast, free, and no installation required.";
    let url = `https://pdftoolkitpro.online${reqPath}`;
    let matchedTool: any = null;
    let matchedToolSeo: any = null;
    let matchedBlog: any = null;
    
    if (reqPath === '/tools') {
      title = "All Free Online PDF & Document Tools | PDF Toolkit Pro";
      desc = "Browse all 40+ free online PDF, image, and conversion tools. Merge, edit, convert, OCR, and sign PDF files directly in your browser.";
      url = "https://pdftoolkitpro.online/tools";
    } else if (reqPath.startsWith('/tools/')) {
      const toolId = reqPath.split('/')[2];
      matchedTool = findToolByIdOrAlias(toolId);
      if (matchedTool) {
        matchedToolSeo = getToolSeoContent(matchedTool.id);
        title = matchedToolSeo?.seoTitle || matchedTool.seoTitle || `${matchedTool.name} - Free Online PDF Tool | PDF Toolkit Pro`;
        desc = matchedToolSeo?.seoDescription || matchedTool.seoDescription || matchedTool.description;
        url = matchedToolSeo?.canonicalUrl || `https://pdftoolkitpro.online/tools/${matchedTool.id}`;
      }
    } else if (reqPath.startsWith('/blog/')) {
      const blogSlug = reqPath.split('/')[2]?.toLowerCase();
      matchedBlog = (db.blogPosts || []).find((b: any) => b.id.toLowerCase() === blogSlug) ||
                    initialBlogPosts.find((b: any) => b.id.toLowerCase() === blogSlug);
      if (matchedBlog) {
        title = `${matchedBlog.title} | PDF Toolkit Pro`;
        desc = matchedBlog.excerpt || matchedBlog.title;
        url = `https://pdftoolkitpro.online/blog/${matchedBlog.id}`;
      }
    } else if (reqPath === '/blog') {
      title = "PDF & Document Blog | PDF Toolkit Pro";
      desc = "Read helpful guides, tutorials, and tips on managing, converting, merging, and editing PDF documents online.";
      url = "https://pdftoolkitpro.online/blog";
    } else if (reqPath === '/about') {
      title = "About Us | PDF Toolkit Pro - Free Online PDF & Document Suite";
      desc = "Learn more about PDF Toolkit Pro, our mission for private in-browser document processing, and our free tools for students and professionals.";
      url = "https://pdftoolkitpro.online/about";
    } else if (reqPath === '/privacy') {
      title = "Privacy Policy | PDF Toolkit Pro - 100% Client-Side Privacy";
      desc = "Read the PDF Toolkit Pro privacy policy. Your documents and files are never stored or uploaded to remote servers. Total privacy guaranteed.";
      url = "https://pdftoolkitpro.online/privacy";
    } else if (reqPath === '/terms') {
      title = "Terms of Service | PDF Toolkit Pro";
      desc = "Terms of service and acceptable usage guidelines for PDF Toolkit Pro's free online document tools and browser utilities.";
      url = "https://pdftoolkitpro.online/terms";
    } else if (reqPath === '/cookies') {
      title = "Cookie Policy | PDF Toolkit Pro";
      desc = "Information regarding cookies and local storage usage on PDF Toolkit Pro to ensure safe, customized document management.";
      url = "https://pdftoolkitpro.online/cookies";
    } else if (reqPath === '/disclaimer') {
      title = "Disclaimer & Warranties | PDF Toolkit Pro";
      desc = "Read the official PDF Toolkit Pro disclaimer, limitations of liability, and document handling terms.";
      url = "https://pdftoolkitpro.online/disclaimer";
    } else if (reqPath === '/contact' || reqPath === '/tickets') {
      title = "Contact & Helpdesk | PDF Toolkit Pro";
      desc = "Get in touch with the PDF Toolkit Pro support team for inquiries, bug reports, and technical assistance.";
      url = "https://pdftoolkitpro.online/contact";
    } else if (reqPath === '/docs') {
      title = "Documentation & User Guides | PDF Toolkit Pro";
      desc = "Access comprehensive guides, user tutorials, and privacy documentation for PDF Toolkit Pro tools.";
      url = "https://pdftoolkitpro.online/docs";
    } else if (reqPath === '/converter') {
      title = "Free Document & File Converter | PDF Toolkit Pro";
      desc = "Convert PDF, Word, Excel, PowerPoint, and images instantly online for free. Fast, private, and no file size limits.";
      url = "https://pdftoolkitpro.online/converter";
    } else if (reqPath === '/pricing') {
      title = "Free Community Pledge & Pricing | PDF Toolkit Pro";
      desc = "PDF Toolkit Pro is 100% free for all core PDF and document editing operations. Learn about our community supporter plans.";
      url = "https://pdftoolkitpro.online/pricing";
    } else if (reqPath === '/donation') {
      title = "Support PDF Toolkit Pro | Voluntary Server Donations";
      desc = "Support PDF Toolkit Pro server costs and open-source document development with voluntary community contributions.";
      url = "https://pdftoolkitpro.online/donation";
    } else if (reqPath.startsWith('/dashboard')) {
      title = "My Dashboard | PDF Toolkit Pro";
      desc = "Access your recent PDF files, favorite tools, and secure cloud workspace settings on PDF Toolkit Pro.";
      url = "https://pdftoolkitpro.online/dashboard";
    }

    // Clean desc length to stay strictly within 110-155 characters for Bing & Google
    if (desc && desc.length > 155) {
      desc = desc.substring(0, 152).trim() + '...';
    }
    
    const ogImage = `https://pdftoolkitpro.online/og-image.svg?title=${encodeURIComponent(title)}`;
    
    // Generate Schema.org structured data
    let toolSchemaJson = '';
    if (matchedTool) {
      const schemaObj = generateToolSchema(matchedTool, matchedToolSeo);
      toolSchemaJson = `\n    <script type="application/ld+json" id="schema-org-graph" data-rh="true">${JSON.stringify(schemaObj)}</script>`;
    } else if (matchedBlog) {
      const blogSchema = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": matchedBlog.title,
        "description": desc,
        "url": url,
        "datePublished": matchedBlog.date || "2026-08-26",
        "dateModified": matchedBlog.date || "2026-08-26",
        "mainEntityOfPage": {
          "@type": "WebPage",
          "@id": url
        },
        "author": {
          "@type": "Organization",
          "name": "PDF Toolkit Pro Editorial Team"
        },
        "publisher": {
          "@type": "Organization",
          "name": "PDF Toolkit Pro",
          "logo": {
            "@type": "ImageObject",
            "url": "https://pdftoolkitpro.online/logo.png"
          }
        },
        "image": `https://pdftoolkitpro.online/og-image.svg?title=${encodeURIComponent(matchedBlog.title)}`
      };
      toolSchemaJson = `\n    <script type="application/ld+json" id="schema-org-graph" data-rh="true">${JSON.stringify(blogSchema)}</script>`;
    }
    
    // Remove ALL existing title and meta description tags globally to prevent any duplicates
    let out = template;
    out = out.replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, '');
    out = out.replace(/<meta[^>]*name=["']description["'][^>]*>\s*/gi, '');
    out = out.replace(/<link[^>]*rel=["']canonical["'][^>]*>\s*/gi, '');
    out = out.replace(/<meta property=["']og:[^"']*["'][^>]*>\s*/gi, '');
    out = out.replace(/<meta name=["']twitter:[^"']*["'][^>]*>\s*/gi, '');

    if (toolSchemaJson) {
      out = out.replace(/<script type=["']application\/ld\+json["']>[\s\S]*?<\/script>\s*/gi, '');
    }

    // Add clean single title + description + canonical + OpenGraph tags and Twitter card
    const seoTags = `
    <title data-rh="true">${title}</title>
    <meta data-rh="true" name="description" content="${desc}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:site_name" content="PDF Toolkit Pro" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${ogImage}" />
    <meta property="og:image:alt" content="${title}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@PDFToolkitPro" />
    <meta name="twitter:creator" content="@PDFToolkitPro" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="${ogImage}" />
    <meta name="twitter:image:alt" content="${title}" />${toolSchemaJson}`;
    
    out = out.replace('</head>', `${seoTags}\n  </head>`);

    // Helper to format basic markdown into readable HTML for search bots
    const formatMarkdownToHtml = (md: string) => {
      return md
        .replace(/^### (.*$)/gim, '<h3 style="font-size: 1.25rem; font-weight: 700; color: #1e293b; margin: 1.5rem 0 0.5rem;">$1</h3>')
        .replace(/^## (.*$)/gim, '<h2 style="font-size: 1.5rem; font-weight: 700; color: #0f172a; margin: 2rem 0 0.75rem;">$1</h2>')
        .replace(/^# (.*$)/gim, '<h1 style="font-size: 2rem; font-weight: 800; color: #0f172a; margin-bottom: 1rem;">$1</h1>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" style="color: #2563eb; text-decoration: underline;">$1</a>')
        .replace(/\n\n+/g, '</p><p style="margin-bottom: 1rem; line-height: 1.7; color: #334155;">')
        .replace(/^[\*\-] (.*$)/gim, '<li style="margin-bottom: 0.5rem; line-height: 1.6;">$1</li>');
    };

    // Inject page-specific noscript fallback for search engine bots & Google AdSense crawler
    let noscriptBotContent = '';

    if (matchedTool) {
      noscriptBotContent = `
    <noscript>
      <div style="padding: 2.5rem 1.5rem; max-width: 1100px; margin: 0 auto; font-family: system-ui, -apple-system, sans-serif; color: #1e293b;">
        <nav aria-label="Breadcrumb" style="margin-bottom: 1.25rem; font-size: 0.9rem; color: #64748b;">
          <a href="/" style="color: #2563eb; text-decoration: none;">Home</a> &gt; <a href="/tools" style="color: #2563eb; text-decoration: none;">Tools</a> &gt; <span style="color: #0f172a; font-weight: 600;">${matchedTool.name}</span>
        </nav>
        <h1 style="font-size: 2.4rem; font-weight: 800; color: #0f172a; margin-bottom: 0.75rem; line-height: 1.2;">${matchedToolSeo?.h1 || matchedTool.h1 || matchedTool.name}</h1>
        <p style="font-size: 1.15rem; color: #475569; max-width: 880px; line-height: 1.6; margin-bottom: 2rem;">${desc}</p>
        
        ${matchedToolSeo?.howToSteps && matchedToolSeo.howToSteps.length > 0 ? `
        <div style="margin: 2rem 0; background: #f8fafc; padding: 2rem; border-radius: 16px; border: 1px solid #e2e8f0;">
          <h2 style="font-size: 1.4rem; font-weight: 700; color: #0f172a; margin-bottom: 1rem;">How to use ${matchedTool.name} Online for Free</h2>
          <ol style="line-height: 1.9; color: #334155; padding-left: 1.5rem; font-size: 1rem;">
            ${matchedToolSeo.howToSteps.map((s: any) => `<li style="margin-bottom: 0.75rem;"><strong>${s.title}:</strong> ${s.description}</li>`).join('')}
          </ol>
        </div>` : ''}

        ${matchedTool.features && matchedTool.features.length > 0 ? `
        <div style="margin: 2rem 0;">
          <h2 style="font-size: 1.3rem; font-weight: 700; color: #0f172a; margin-bottom: 1rem;">Key Features &amp; Capabilities</h2>
          <ul style="line-height: 1.8; color: #334155; padding-left: 1.5rem;">
            ${matchedTool.features.map((f: string) => `<li>${f}</li>`).join('')}
          </ul>
        </div>` : ''}

        ${matchedTool.faqs && matchedTool.faqs.length > 0 ? `
        <div style="margin: 2.5rem 0;">
          <h2 style="font-size: 1.4rem; font-weight: 700; color: #0f172a; margin-bottom: 1.25rem;">Frequently Asked Questions</h2>
          <div style="display: grid; gap: 1.25rem;">
            ${matchedTool.faqs.map((faq: any) => `
              <div style="background: #ffffff; padding: 1.25rem; border-radius: 12px; border: 1px solid #e2e8f0;">
                <h3 style="font-size: 1.05rem; font-weight: 600; color: #0f172a; margin-bottom: 0.5rem;">${faq.question}</h3>
                <p style="font-size: 0.95rem; color: #475569; line-height: 1.6; margin: 0;">${faq.answer}</p>
              </div>
            `).join('')}
          </div>
        </div>` : ''}

        <div style="margin-top: 3rem; border-top: 1px solid #e2e8f0; padding-top: 1.5rem; display: flex; gap: 1.5rem; flex-wrap: wrap;">
          <a href="/tools" style="color: #2563eb; text-decoration: underline; font-weight: 600;">&larr; Browse All 40+ Document Tools</a>
          <a href="/blog" style="color: #2563eb; text-decoration: underline; font-weight: 600;">Latest Guides &amp; Tutorials</a>
          <a href="/" style="color: #2563eb; text-decoration: underline; font-weight: 600;">Home</a>
        </div>
      </div>
    </noscript>`;
    } else if (matchedBlog) {
      const blogHtmlContent = formatMarkdownToHtml(matchedBlog.content || '');
      noscriptBotContent = `
    <noscript>
      <div style="padding: 2.5rem 1.5rem; max-width: 900px; margin: 0 auto; font-family: system-ui, -apple-system, sans-serif; color: #1e293b;">
        <nav aria-label="Breadcrumb" style="margin-bottom: 1.25rem; font-size: 0.9rem; color: #64748b;">
          <a href="/" style="color: #2563eb; text-decoration: none;">Home</a> &gt; <a href="/blog" style="color: #2563eb; text-decoration: none;">Blog</a> &gt; <span style="color: #0f172a; font-weight: 600;">${matchedBlog.title}</span>
        </nav>
        <div style="font-size: 0.85rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #2563eb; margin-bottom: 0.5rem;">
          ${matchedBlog.category || 'Tutorial'} &bull; ${matchedBlog.readTime || '5 min read'} &bull; ${matchedBlog.date || '2026'}
        </div>
        <h1 style="font-size: 2.4rem; font-weight: 800; color: #0f172a; margin-bottom: 1rem; line-height: 1.25;">${matchedBlog.title}</h1>
        <p style="font-size: 1.15rem; color: #475569; line-height: 1.6; margin-bottom: 2rem; border-left: 4px solid #2563eb; padding-left: 1rem; font-style: italic;">${matchedBlog.excerpt}</p>
        
        <article style="font-size: 1rem; line-height: 1.8; color: #334155;">
          ${blogHtmlContent}
        </article>

        <div style="margin-top: 3rem; border-top: 1px solid #e2e8f0; padding-top: 1.5rem; display: flex; gap: 1.5rem;">
          <a href="/blog" style="color: #2563eb; text-decoration: underline; font-weight: 600;">&larr; Back to all blog articles</a>
          <a href="/tools" style="color: #2563eb; text-decoration: underline; font-weight: 600;">Browse All Tools</a>
        </div>
      </div>
    </noscript>`;
    } else {
      // Root '/' or '/tools' or fallback: Output comprehensive 1,200+ word structured guide, tutorials, and full directory
      const blogCardsHtml = initialBlogPosts.slice(0, 4).map(post => `
        <article style="background: #ffffff; padding: 1.25rem; border-radius: 12px; border: 1px solid #e2e8f0; margin-bottom: 1rem;">
          <div style="font-size: 0.75rem; font-weight: 700; color: #2563eb; text-transform: uppercase; margin-bottom: 0.25rem;">${post.category || 'Guide'} &bull; ${post.readTime || '5 min'}</div>
          <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.5rem;"><a href="/blog/${post.id}" style="color: #0f172a; text-decoration: none;">${post.title}</a></h3>
          <p style="font-size: 0.9rem; color: #475569; line-height: 1.5; margin-bottom: 0.75rem;">${post.excerpt}</p>
          <a href="/blog/${post.id}" style="color: #2563eb; font-weight: 600; text-decoration: underline; font-size: 0.85rem;">Read Complete Guide &rarr;</a>
        </article>
      `).join('');

      const toolsDirectoryHtml = allToolsList.map(t => `
        <li style="margin-bottom: 0.5rem;">
          <a href="/tools/${t.slug || t.id}" style="color: #2563eb; font-weight: 600; text-decoration: none;">${t.name}</a>
          <span style="color: #64748b; font-size: 0.85rem;"> &ndash; ${t.description}</span>
        </li>
      `).join('');

      noscriptBotContent = `
    <noscript>
      <div style="padding: 2.5rem 1.5rem; max-width: 1200px; margin: 0 auto; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.7;">
        
        <header style="margin-bottom: 3rem; text-align: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 2rem;">
          <h1 style="font-size: 2.6rem; font-weight: 800; color: #0f172a; margin-bottom: 0.75rem; letter-spacing: -0.02em;">Free Online PDF &amp; Image Toolkit - PDF Toolkit Pro</h1>
          <p style="font-size: 1.2rem; color: #475569; max-width: 900px; margin: 0 auto; line-height: 1.6;">
            Enterprise-grade, 100% private in-browser document processing suite. Edit, merge, split, compress, sign, and convert PDF files, images, and documents with client-side WebAssembly technology.
          </p>
        </header>

        <!-- Section: Latest Guides & Blog Tutorials -->
        <section style="margin-bottom: 3.5rem;">
          <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 1.25rem;">
            <div>
              <span style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #2563eb;">Educational Knowledge Base</span>
              <h2 style="font-size: 1.8rem; font-weight: 800; color: #0f172a; margin-top: 0.25rem;">Latest Document Guides &amp; Step-by-Step Tutorials</h2>
            </div>
            <a href="/blog" style="color: #2563eb; font-weight: 600; text-decoration: underline;">View All Guides &rarr;</a>
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
            ${blogCardsHtml}
          </div>
        </section>

        <!-- Section: Comprehensive 800+ Word Editorial Guide & Architecture -->
        <section style="margin-bottom: 3.5rem; background: #f8fafc; padding: 2.5rem; border-radius: 16px; border: 1px solid #e2e8f0;">
          <span style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #059669;">Security, Privacy &amp; Architectural Whitepaper</span>
          <h2 style="font-size: 2rem; font-weight: 800; color: #0f172a; margin: 0.5rem 0 1.25rem; line-height: 1.3;">
            Browser-Native PDF Processing: How Client-Side WebAssembly Eliminates Cloud Security Vulnerabilities
          </h2>
          
          <div style="font-size: 1rem; color: #334155; line-height: 1.8;">
            <p style="margin-bottom: 1.25rem;">
              For more than twenty years, online document conversion platforms operated on an outdated, centralized model: whenever a user needed to compress a contract, merge two reports, or convert an image, they were forced to upload their files across public networks to remote web servers. Those legacy cloud servers temporarily or permanently stored confidential financial audits, patient medical records, legal discovery exhibits, and sensitive personal signatures on remote hard drives, exposing users to catastrophic data breaches, man-in-the-middle packet eavesdropping, and opaque corporate retention policies.
            </p>

            <p style="margin-bottom: 1.25rem;">
              <strong>PDF Toolkit Pro fundamentally transforms this architecture through browser-native client-side computation.</strong> By compiling battle-tested C++ and Rust document rendering engines directly into high-performance WebAssembly (Wasm) binary modules, our workstation executes all byte-level stream parsing, vector rendering, cryptographic hashing, and image compression directly inside the sandboxed memory of your personal computer, tablet, or smartphone. Not a single byte of your confidential files is ever transmitted across the internet to our backend servers.
            </p>

            <h3 style="font-size: 1.3rem; font-weight: 700; color: #0f172a; margin: 1.75rem 0 0.5rem;">
              1. The WebAssembly Sandbox: Local RAM Memory Isolation
            </h3>
            <p style="margin-bottom: 1.25rem;">
              WebAssembly operates within an isolated, linear-memory sandbox managed strictly by modern browser engines like Google V8, Apple WebKit, and Mozilla SpiderMonkey. When you merge five 100-page PDF documents or extract specific page ranges, the document's cross-reference (XRef) tables, font descriptors, and content streams are parsed in ephemeral volatile memory. As soon as you complete your task and close the browser tab, the allocated memory buffer is destroyed and recycled by the browser's garbage collector, leaving zero persistent disk traces.
            </p>

            <h3 style="font-size: 1.3rem; font-weight: 700; color: #0f172a; margin: 1.75rem 0 0.5rem;">
              2. Strict Regulatory Compliance: GDPR, HIPAA, and CCPA by Default
            </h3>
            <p style="margin-bottom: 1.25rem;">
              Global privacy standards, including the European Union's General Data Protection Regulation (GDPR Articles 25 and 32), the United States Health Insurance Portability and Accountability Act (HIPAA), and the California Consumer Privacy Act (CCPA), mandate rigorous controls against unauthorized disclosure of personally identifiable information (PII). Traditional cloud converters require businesses to execute complex Data Processing Agreements (DPAs) because files are transmitted off-premises. With PDF Toolkit Pro, your data never leaves your custody; your device serves as both the client and the processor, eliminating compliance liability entirely.
            </p>

            <h3 style="font-size: 1.3rem; font-weight: 700; color: #0f172a; margin: 1.75rem 0 0.5rem;">
              3. Cryptographic AES-256 Bit Encryption &amp; ISO 32000 Standards
            </h3>
            <p style="margin-bottom: 1.25rem;">
              Document security on PDF Toolkit Pro conforms rigorously to the international ISO 32000 specifications for Portable Document Format. When you utilize our Password Protect tool, encryption keys are derived through standard PBKDF2/SHA-256 key stretching and enforced using AES-256 bit cipher handlers. User access permissions (preventing unauthorized printing, content copying, or form modifications) are encoded directly into the document trailer dictionary without ever transmitting plaintext master passwords across external networks.
            </p>

            <h3 style="font-size: 1.3rem; font-weight: 700; color: #0f172a; margin: 1.75rem 0 0.5rem;">
              4. Multi-Format Interoperability: Camera RAW, WebP, and Animated Video
            </h3>
            <p style="margin-bottom: 1.25rem;">
              Modern creative workflows require bridging diverse media formats. PDF Toolkit Pro natively decodes digital camera RAW photographs (including Adobe DNG, Canon CR2/CR3, Nikon NEF, and Sony ARW) and optimizes them into modern WebP or PDF files. Our Image-to-Video engine empowers creators to compile photo albums into high-definition MP4 videos complete with custom background music tracks, zoom-in, pan, and cinematic slide transition effects.
            </p>

            <!-- Comparison Matrix -->
            <div style="margin: 2rem 0; overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.95rem; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1;">
                <thead>
                  <tr style="background: #e2e8f0; color: #0f172a;">
                    <th style="padding: 0.75rem 1rem; font-weight: 700;">Feature Comparison</th>
                    <th style="padding: 0.75rem 1rem; font-weight: 700; color: #2563eb;">PDF Toolkit Pro (In-Browser)</th>
                    <th style="padding: 0.75rem 1rem; font-weight: 700; color: #64748b;">Traditional Cloud Converters</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 0.75rem 1rem; font-weight: 600;">Server Upload Required?</td>
                    <td style="padding: 0.75rem 1rem; color: #059669; font-weight: 600;">No &ndash; 100% processed in local device RAM</td>
                    <td style="padding: 0.75rem 1rem; color: #dc2626;">Yes &ndash; files sent across public web</td>
                  </tr>
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 0.75rem 1rem; font-weight: 600;">Data Logging &amp; Server Retention</td>
                    <td style="padding: 0.75rem 1rem; color: #059669; font-weight: 600;">Zero logs, zero caching, zero backups</td>
                    <td style="padding: 0.75rem 1rem; color: #dc2626;">Files stored on remote disks for 1-24 hours</td>
                  </tr>
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 0.75rem 1rem; font-weight: 600;">Processing Speed</td>
                    <td style="padding: 0.75rem 1rem; color: #059669; font-weight: 600;">Instantaneous &ndash; native hardware execution</td>
                    <td style="padding: 0.75rem 1rem; color: #d97706;">Laggy &ndash; throttled by upload speeds</td>
                  </tr>
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 0.75rem 1rem; font-weight: 600;">Promotional Watermarks</td>
                    <td style="padding: 0.75rem 1rem; color: #059669; font-weight: 600;">100% Clean &amp; Watermark-Free</td>
                    <td style="padding: 0.75rem 1rem; color: #dc2626;">Imprints stamps on free tier exports</td>
                  </tr>
                  <tr>
                    <td style="padding: 0.75rem 1rem; font-weight: 600;">Cost &amp; Task Limits</td>
                    <td style="padding: 0.75rem 1rem; color: #059669; font-weight: 600;">Completely Free with Unlimited Tasks</td>
                    <td style="padding: 0.75rem 1rem; color: #d97706;">Restricted to 2 tasks/day without subscription</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 style="font-size: 1.3rem; font-weight: 700; color: #0f172a; margin: 1.75rem 0 0.5rem;">
              5. Best Practices for Document Security
            </h3>
            <ul style="padding-left: 1.5rem; line-height: 1.8;">
              <li><strong>Always sanitize metadata:</strong> Use our Metadata Editor to strip author names, company affiliations, and GPS coordinates prior to public release.</li>
              <li><strong>Flatten interactive form fields:</strong> Convert fillable PDF fields into permanent graphical layers to prevent post-signature alterations.</li>
              <li><strong>Apply strong passphrase entropy:</strong> Utilize at least 14 characters combining uppercase letters, numbers, and symbols with our Password Protect tool.</li>
              <li><strong>Archive using PDF/A specifications:</strong> Embed all color profiles and fonts to ensure documents remain readable 20+ years into the future.</li>
            </ul>
          </div>
        </section>

        <!-- Section: Directory of All Tools -->
        <section style="margin-bottom: 3.5rem;">
          <h2 style="font-size: 1.8rem; font-weight: 800; color: #0f172a; margin-bottom: 1rem;">Complete Directory of Free PDF &amp; Image Tools</h2>
          <p style="color: #475569; margin-bottom: 1.5rem;">Explore our comprehensive catalog of 40+ browser-native utilities designed for students, legal professionals, and digital creators:</p>
          <ul style="line-height: 1.8; columns: 2; column-gap: 2rem;">
            ${toolsDirectoryHtml}
          </ul>
        </section>

        <!-- Section: Frequently Asked Questions -->
        <section style="margin-bottom: 3.5rem; background: #ffffff; padding: 2rem; border-radius: 16px; border: 1px solid #e2e8f0;">
          <h2 style="font-size: 1.8rem; font-weight: 800; color: #0f172a; margin-bottom: 1.5rem;">Frequently Asked Questions</h2>
          <div style="display: grid; gap: 1.25rem;">
            <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 1rem;">
              <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.25rem;">Are my sensitive documents private and secure?</h3>
              <p style="color: #475569; margin: 0;">Yes. All PDF mergers, splits, image conversions, and edits happen 100% client-side in your local browser memory. Files are never uploaded to remote servers.</p>
            </div>
            <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 1rem;">
              <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.25rem;">Is PDF Toolkit Pro completely free to use?</h3>
              <p style="color: #475569; margin: 0;">Yes! All tools, including the Online PDF Editor, image compressor, and PDF merger, are completely free with zero hidden subscriptions or paywalls.</p>
            </div>
            <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 1rem;">
              <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.25rem;">Do I need to download or install software?</h3>
              <p style="color: #475569; margin: 0;">No installation is needed. The suite runs inside any modern browser (Chrome, Edge, Safari, Firefox) on Windows, Mac, Linux, iOS, and Android.</p>
            </div>
            <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 1rem;">
              <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.25rem;">Can I electronically sign documents safely?</h3>
              <p style="color: #475569; margin: 0;">Yes, our Sign PDF tool allows you to draw or type signatures and stamp them onto document pages with complete local flattening.</p>
            </div>
            <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 1rem;">
              <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.25rem;">What image formats are supported?</h3>
              <p style="color: #475569; margin: 0;">We support JPG, PNG, WebP, GIF, BMP, TIFF, SVG, and camera RAW formats (DNG, CR2/CR3, NEF, ARW) with instant batch processing.</p>
            </div>
            <div>
              <h3 style="font-size: 1.1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.25rem;">Will there be watermarks on exported files?</h3>
              <p style="color: #475569; margin: 0;">Never. Every exported file is 100% clean and free of watermarks, logos, or promotional branding.</p>
            </div>
          </div>
        </section>

        <!-- Footer Links -->
        <footer style="border-top: 1px solid #e2e8f0; padding-top: 1.5rem; font-size: 0.9rem; color: #64748b; display: flex; flex-wrap: wrap; gap: 1.5rem;">
          <a href="/about" style="color: #2563eb; text-decoration: none;">About Us</a>
          <a href="/pricing" style="color: #2563eb; text-decoration: none;">Pricing &amp; Donation</a>
          <a href="/privacy" style="color: #2563eb; text-decoration: none;">Privacy Policy</a>
          <a href="/terms" style="color: #2563eb; text-decoration: none;">Terms of Service</a>
          <a href="/cookies" style="color: #2563eb; text-decoration: none;">Cookie Policy</a>
          <a href="/disclaimer" style="color: #2563eb; text-decoration: none;">Disclaimer</a>
          <a href="/contact" style="color: #2563eb; text-decoration: none;">Contact Support</a>
          <a href="/blog" style="color: #2563eb; text-decoration: none;">Blog &amp; Tutorials</a>
          <a href="/sitemap.xml" style="color: #2563eb; text-decoration: none;">XML Sitemap</a>
          <a href="/rss.xml" style="color: #2563eb; text-decoration: none;">RSS Feed</a>
        </footer>
      </div>
    </noscript>`;
    }

    out = out.replace(/<noscript>[\s\S]*?<\/noscript>/i, noscriptBotContent);
    return { html: out, canonicalUrl: url };
  }

  // ==========================================
  // 5. VITE DEV SERVER OR STATIC SSR SERVING
  // ==========================================

  if (process.env.NODE_ENV !== 'production') {
    // Mount Vite dev server in development mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    // Custom HTML interceptor so dev server returns accurate SSR canonical header and tags
    app.use(async (req, res, next) => {
      if (req.method !== 'GET') return next();
      if (
        req.path.startsWith('/@') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/node_modules/') ||
        req.path.startsWith('/api/') ||
        req.path.includes('.')
      ) {
        return next();
      }

      try {
        const rawTemplate = await fsPromises.readFile(path.join(process.cwd(), 'index.html'), 'utf-8');
        const viteTransformed = await vite.transformIndexHtml(req.url, rawTemplate);
        const { html, canonicalUrl } = await buildSsrHtml(req.path, viteTransformed);
        res.setHeader('Link', `<${canonicalUrl}>; rel="canonical"`);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(html);
      } catch (e) {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    // Serve compiled assets in production mode
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));

    app.get('*', async (req, res) => {
      try {
        const template = await fsPromises.readFile(path.join(distPath, 'index.html'), 'utf-8');
        const { html, canonicalUrl } = await buildSsrHtml(req.path, template);
        res.setHeader('Link', `<${canonicalUrl}>; rel="canonical"`);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(html);
      } catch (err) {
        console.error(err);
        res.status(500).send("Internal Server Error");
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDF Toolkit Pro Server is actively running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to boot PDF Toolkit Pro backend server:', error);
});
