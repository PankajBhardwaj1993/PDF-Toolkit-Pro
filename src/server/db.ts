import fs from 'fs';
import path from 'path';
import { BlogPost, Plan, SupportTicket, User, RecentFile } from '../types';
import { initialBlogPosts } from '../data/blogData';

// Persistent file-backed JSON state manager for the Express server
export class Database {
  private storageFilePath: string = path.join(process.cwd(), 'data_store.json');
  private _isDonationDisabled: boolean = false;

  get isDonationDisabled(): boolean {
    return this._isDonationDisabled;
  }

  set isDonationDisabled(val: boolean) {
    this._isDonationDisabled = val;
    this.saveToDisk();
  }

  users: User[] = [
    {
      id: 'usr_admin',
      email: 'admin@pdftoolkitpro.online',
      username: 'System Admin',
      role: 'admin',
      subscription: 'enterprise',
      createdAt: '2026-01-15T10:00:00Z',
    },
    {
      id: 'usr_premium',
      email: 'premium@example.com',
      username: 'Sarah Connor',
      role: 'user',
      subscription: 'pro',
      createdAt: '2026-03-10T14:30:00Z',
    },
    {
      id: 'usr_free',
      email: 'free@example.com',
      username: 'John Doe',
      role: 'user',
      subscription: 'free',
      createdAt: '2026-06-01T09:15:00Z',
    }
  ];

  recentFiles: RecentFile[] = [
    {
      id: 'f_001',
      name: 'annual_report_draft.pdf',
      size: '2.4 MB',
      type: 'application/pdf',
      toolUsed: 'Merge PDF',
      date: '2026-07-06T18:45:00Z',
      status: 'completed',
    },
    {
      id: 'f_002',
      name: 'invoice_receipt.jpg',
      size: '850 KB',
      type: 'image/jpeg',
      toolUsed: 'JPG to PDF',
      date: '2026-07-06T15:20:00Z',
      status: 'completed',
    },
    {
      id: 'f_003',
      name: 'lecture_notes.pdf',
      size: '12.1 MB',
      type: 'application/pdf',
      toolUsed: 'AI Document Summarizer',
      date: '2026-07-05T11:05:00Z',
      status: 'completed',
    }
  ];

  supportTickets: SupportTicket[] = [
    {
      id: 't_001',
      subject: 'Unable to process OCR on scanned Arabic text',
      message: 'I uploaded an Arabic document and the OCR tool produced gibberish. Does this support Arabic?',
      status: 'pending',
      category: 'AI Tools',
      date: '2026-07-05T08:00:00Z',
      replies: [
        {
          sender: 'user',
          message: 'I uploaded an Arabic document and the OCR tool produced gibberish. Does this support Arabic?',
          date: '2026-07-05T08:00:00Z',
        },
        {
          sender: 'support',
          message: 'Hi! Currently our OCR utilizes Gemini models which support multiple languages including Arabic. Could you please check the quality of your scan or select Arabic from the options? We are reviewing this for you.',
          date: '2026-07-05T12:00:00Z',
        }
      ]
    },
    {
      id: 't_002',
      subject: 'Stripe Payment Issue - Invoice request',
      message: 'My card was charged for the Pro annual plan but I have not received the PDF invoice.',
      status: 'resolved',
      category: 'Billing',
      date: '2026-07-04T10:15:00Z',
      replies: [
        {
          sender: 'user',
          message: 'My card was charged for the Pro annual plan but I have not received the PDF invoice.',
          date: '2026-07-04T10:15:00Z',
        },
        {
          sender: 'support',
          message: 'Hello! I have generated your tax invoice #INV-2026-9482. You can download it directly from your billing tab now. Let us know if you need anything else.',
          date: '2026-07-04T14:00:00Z',
        }
      ]
    }
  ];

  blogPosts: BlogPost[] = [...initialBlogPosts];

  plans: Plan[] = [
    {
      id: 'p_free',
      name: 'Basic Suite',
      price: '$0',
      period: 'month',
      features: [
        'Access to 25+ PDF, Image, and Text tools',
        'Max 5 file conversions per day',
        'Up to 10MB per file upload limit',
        'Standard processing speeds',
        'Ad-supported experience',
      ],
      color: 'border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-slate-100',
    },
    {
      id: 'p_pro',
      name: 'Pro Member',
      price: '$9',
      period: 'month',
      features: [
        'Unrestricted, unlimited conversions',
        'Generous 2GB file upload size limits',
        'Gemini AI suite (OCR, Summarizer, Translation)',
        'Sign, password protect, and secure PDFs',
        'Ad-free workspace with ultra-fast servers',
        'Priority 24/7 Email and chat support',
      ],
      popular: true,
      color: 'border-blue-500 text-blue-600 dark:text-blue-400 ring-2 ring-blue-500/30',
    },
    {
      id: 'p_enterprise',
      name: 'Enterprise API',
      price: '$49',
      period: 'month',
      features: [
        'All Pro Member benefits included',
        'Full REST API access with custom API keys',
        'Team management dashboard (up to 20 seats)',
        'Custom watermark and brand integrations',
        '99.9% uptime SLA and dedicated account managers',
        'Custom billing and invoicing terms',
      ],
      color: 'border-purple-500 text-purple-600 dark:text-purple-400 ring-1 ring-purple-500/20',
    }
  ];

  analytics = {
    totalFilesProcessed: 28,
    activeUsers: 3,
    premiumSubscribers: 2,
    monthlyRevenue: 58,
    platformUptime: '99.98%',
    toolStats: [
      { name: 'Merge PDF', count: 5 },
      { name: 'Split PDF', count: 2 },
      { name: 'Rotate PDF', count: 3 },
      { name: 'Delete PDF Pages', count: 0 },
      { name: 'Extract PDF Pages', count: 1 },
      { name: 'Add Page Numbers', count: 0 },
      { name: 'Add Watermark', count: 2 },
      { name: 'Protect PDF', count: 1 },
      { name: 'Compress PDF', count: 4 },
      { name: 'Sign PDF', count: 1 },
      { name: 'Draw Signature', count: 2 },
      { name: 'Image Utilities', count: 0 },
      { name: 'AI Document OCR', count: 3 },
      { name: 'AI Summarizer', count: 4 },
      { name: 'AI Table Extractor', count: 1 },
      { name: 'Online PDF Editor', count: 2 }
    ],
    userGrowth: [
      { month: 'Jan', users: 1200 },
      { month: 'Feb', users: 1900 },
      { month: 'Mar', users: 2800 },
      { month: 'Apr', users: 4100 },
      { month: 'May', users: 5900 },
      { month: 'Jun', users: 8421 },
    ],
    revenueGrowth: [
      { month: 'Jan', rev: 450 },
      { month: 'Feb', rev: 900 },
      { month: 'Mar', rev: 1400 },
      { month: 'Apr', rev: 1950 },
      { month: 'May', rev: 2500 },
      { month: 'Jun', rev: 3078 },
    ]
  };

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (fs.existsSync(this.storageFilePath)) {
        const raw = fs.readFileSync(this.storageFilePath, 'utf-8');
        const data = JSON.parse(raw);
        if (typeof data.isDonationDisabled === 'boolean') {
          this.isDonationDisabled = data.isDonationDisabled;
        }
        if (Array.isArray(data.blogPosts)) {
          const initialMap = new Map(initialBlogPosts.map(b => [b.id, b]));
          const customPosts = data.blogPosts.filter((b: BlogPost) => !initialMap.has(b.id));
          this.blogPosts = [...initialBlogPosts, ...customPosts];
        } else {
          this.blogPosts = [...initialBlogPosts];
        }
        if (Array.isArray(data.supportTickets)) {
          this.supportTickets = data.supportTickets;
        }
        if (Array.isArray(data.recentFiles)) {
          this.recentFiles = data.recentFiles;
        }
        if (Array.isArray(data.users) && data.users.length > 0) {
          this.users = data.users;
        }
        if (data.analytics) {
          this.analytics = { ...this.analytics, ...data.analytics };
        }
      } else {
        this.saveToDisk();
      }
    } catch (e) {
      console.error('Failed to load database from disk:', e);
    }
  }

  saveToDisk() {
    try {
      const data = {
        isDonationDisabled: this.isDonationDisabled,
        blogPosts: this.blogPosts,
        supportTickets: this.supportTickets,
        recentFiles: this.recentFiles,
        users: this.users,
        analytics: this.analytics
      };
      fs.writeFileSync(this.storageFilePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (e) {
      console.error('Failed to save database to disk:', e);
    }
  }

  setDonationDisabled(disabled: boolean) {
    this.isDonationDisabled = disabled;
    this.saveToDisk();
  }

  addFile(file: RecentFile) {
    this.recentFiles.unshift(file);
    if (this.recentFiles.length > 20) {
      this.recentFiles.pop();
    }
    this.analytics.totalFilesProcessed += 1;
    
    // Dynamically increment the count for toolUsed
    const toolName = file.toolUsed || 'Unknown Tool';
    const existing = this.analytics.toolStats.find(t => t.name.toLowerCase() === toolName.toLowerCase());
    if (existing) {
      existing.count += 1;
    } else {
      this.analytics.toolStats.push({ name: toolName, count: 1 });
    }
    this.saveToDisk();
  }

  addTicket(ticket: SupportTicket) {
    this.supportTickets.unshift(ticket);
    this.saveToDisk();
  }

  addTicketReply(ticketId: string, reply: { sender: 'user' | 'support'; message: string; date: string }) {
    const ticket = this.supportTickets.find(t => t.id === ticketId);
    if (ticket) {
      ticket.replies.push(reply);
      ticket.status = reply.sender === 'user' ? 'pending' : 'resolved';
      this.saveToDisk();
    }
  }

  updateTicketStatus(ticketId: string, status: 'open' | 'pending' | 'resolved') {
    const ticket = this.supportTickets.find(t => t.id === ticketId);
    if (ticket) {
      ticket.status = status;
      this.saveToDisk();
      return ticket;
    }
    return null;
  }

  deleteTicket(ticketId: string) {
    const beforeLen = this.supportTickets.length;
    this.supportTickets = this.supportTickets.filter(t => t.id !== ticketId);
    const wasDeleted = this.supportTickets.length < beforeLen;
    if (wasDeleted) {
      this.saveToDisk();
    }
    return wasDeleted;
  }

  addBlog(blog: BlogPost) {
    this.blogPosts.unshift(blog);
    this.saveToDisk();
  }

  updateBlog(blogId: string, updatedFields: Partial<BlogPost>) {
    const index = this.blogPosts.findIndex(b => b.id === blogId);
    if (index !== -1) {
      this.blogPosts[index] = { ...this.blogPosts[index], ...updatedFields };
      this.saveToDisk();
      return this.blogPosts[index];
    }
    return null;
  }

  deleteBlog(blogId: string) {
    this.blogPosts = this.blogPosts.filter(b => b.id !== blogId);
    this.saveToDisk();
  }
}

export const db = new Database();
