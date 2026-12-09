'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Announcement,
  HeroSlide,
  Unit,
  UnitCategory,
  UnitContent,
  Employee,
  DocumentRecord,
  SectorStatCard,
  SystemInfo,
  AdminTab,
} from '@/types';
import { initialSectorStats } from '@/lib/mock-data';
import { getErrorMessage } from '@/lib/errors';
import { getOptimizedImageUrl, extractGoogleDriveFileId } from '@/lib/config';
import {
  ShieldCheck,
  LogOut,
  ArrowLeft,
  Bell,
  Image as ImageIcon,
  GraduationCap,
  Layers,
  Users,
  FileText,
  Activity,
  Plus,
  Trash2,
  Edit,
  RefreshCw,
  Upload,
  CheckCircle,
  AlertCircle,
  Loader2,
  ExternalLink,
  X,
  BarChart3,
  Save,
  RotateCcw,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const router = useRouter();

  // Authentication & Loading States
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('hebahan');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Tab Data States
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([]);
  const [sectorStats, setSectorStats] = useState<SectorStatCard[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<UnitCategory[]>([]);
  const [selectedUnitIdForContent, setSelectedUnitIdForContent] = useState<string>('');
  const [unitContentList, setUnitContentList] = useState<UnitContent[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocUnitFilter, setSelectedDocUnitFilter] = useState<string>('all');
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);

  // Form States (Inline Editors)
  const [editingAnnouncement, setEditingAnnouncement] = useState<Partial<Announcement> | null>(null);
  const [editingUnit, setEditingUnit] = useState<Partial<Unit> | null>(null);
  const [editingContent, setEditingContent] = useState<Partial<UnitContent> | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Partial<Employee> | null>(null);
  const [editingDocument, setEditingDocument] = useState<Partial<DocumentRecord> | null>(null);

  // File Upload Processing States
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingStats, setIsSavingStats] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [isRefreshingLogs, setIsRefreshingLogs] = useState(false);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadUnitContent = useCallback(async (unitId: string) => {
    if (!unitId) return;
    try {
      const res = await fetch(`/api/admin/units/${unitId}/content`);
      const data = await res.json();
      if (data.success) {
        setUnitContentList(data.data);
      }
    } catch { }
  }, []);

  const loadAllData = useCallback(async () => {
    try {
      const [hebahanRes, albumRes, statsRes, unitsRes, empRes, docRes, sysRes] = await Promise.all([
        fetch('/api/admin/announcements').then((r) => r.json()),
        fetch('/api/admin/hero-album').then((r) => r.json()),
        fetch('/api/admin/sector-stats').then((r) => r.json()),
        fetch('/api/admin/units').then((r) => r.json()),
        fetch('/api/admin/employees').then((r) => r.json()),
        fetch('/api/admin/documents').then((r) => r.json()),
        fetch('/api/admin/system-info').then((r) => r.json()),
      ]);

      if (hebahanRes.success) setAnnouncements(hebahanRes.data);
      if (albumRes.success) setHeroSlides(albumRes.data);
      if (statsRes.success) setSectorStats(statsRes.data);
      if (unitsRes.success) {
        setUnits(unitsRes.data);
        if (unitsRes.data.length > 0) {
          setSelectedUnitIdForContent((prev) => {
            const current = prev || unitsRes.data[0].unitId;
            loadUnitContent(current);
            return current;
          });
        }
      }
      if (empRes.success) setEmployees(empRes.data);
      if (docRes.success) setDocuments(docRes.data);
      if (sysRes.success) setSystemInfo(sysRes.data);
    } catch (err) {
      console.error('Error loading admin data:', err);
    }
  }, [loadUnitContent]);

  const refreshAuditLogs = useCallback(async () => {
    setIsRefreshingLogs(true);
    try {
      const res = await fetch('/api/admin/audit-logs?limit=30');
      const data = await res.json();
      if (data.success && data.data) {
        setSystemInfo((prev) => (prev ? { ...prev, auditLogs: data.data } : null));
      }
    } catch {
      // silent
    } finally {
      setIsRefreshingLogs(false);
    }
  }, []);

  // Poll audit logs in real-time when system tab is active
  useEffect(() => {
    if (activeTab === 'system' && isAuthenticated) {
      refreshAuditLogs();
      const interval = setInterval(refreshAuditLogs, 10000);
      return () => clearInterval(interval);
    }
  }, [activeTab, isAuthenticated, refreshAuditLogs]);

  // Verify Admin Session on mount
  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated && data.user?.role === 'admin') {
          setIsAuthenticated(true);
          loadAllData();
        } else {
          setIsAuthenticated(false);
        }
      })
      .catch(() => setIsAuthenticated(false));
  }, [loadAllData]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  };

  // --- Helper: Compress Image Before Upload to avoid Payload Size Limits ---
  const compressImageFile = async (
    file: File,
    maxWidth = 1600,
    maxHeight = 1600,
    quality = 0.82
  ): Promise<{ data: string; contentType: string }> => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      const reader = new FileReader();
      const rawData = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      return { data: rawData, contentType: file.type };
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ data: reader.result as string, contentType: file.type });
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve({ data: compressed, contentType: 'image/jpeg' });
        };
        img.onerror = () => {
          resolve({ data: reader.result as string, contentType: file.type });
        };
        img.src = reader.result as string;
      };
      reader.onerror = () => {
        resolve({ data: '', contentType: file.type });
      };
      reader.readAsDataURL(file);
    });
  };

  // --- Base64 File Uploader Helper ---
  const handleFileUpload = async (
    file: File,
    folderId?: string
  ): Promise<{ fileId: string; viewUrl: string; directUrl: string; fileName: string } | null> => {
    setIsUploading(true);
    try {
      const { data: base64Data, contentType } = await compressImageFile(file);
      if (!base64Data) {
        throw new Error('Gagal membaca data fail.');
      }

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: base64Data,
          fileName: file.name,
          contentType,
          folderId,
        }),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.error || 'Muat naik gagal');
      }

      showToast(`Fail '${file.name}' berjaya dimuat naik ke Google Drive!`);
      return resData.data;
    } catch (err: unknown) {
      showToast(getErrorMessage(err) || 'Gagal memuat naik fail.', 'error');
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  // --- CRUD: Announcements ---
  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAnnouncement?.title) return;

    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingAnnouncement),
      });

      const resData = await res.json();
      if (resData.success) {
        showToast(resData.message || 'Hebahan disimpan.');
        setEditingAnnouncement(null);
        const refetch = await fetch('/api/admin/announcements').then((r) => r.json());
        if (refetch.success) setAnnouncements(refetch.data);
      } else {
        showToast(resData.error || 'Ralat menyimpan hebahan', 'error');
      }
    } catch {
      showToast('Ralat sambungan pelayan.', 'error');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm('Adakah anda pasti ingin memadam hebahan ini?')) return;
    try {
      const res = await fetch(`/api/admin/announcements/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Hebahan dipadam.');
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      }
    } catch {
      showToast('Gagal memadam.', 'error');
    }
  };

  // --- CRUD: Hero Album ---
  const handleAddHeroSlideById = async () => {
    const input = window.prompt('Masukkan ID fail Google Drive (cth: 1aJu8cjo7In9r4i0BS0V9j5gs8hwYddu1) atau URL imej bagi slaid hero:');
    if (!input || !input.trim()) return;
    const trimmed = input.trim();
    const isDriveId = /^[a-zA-Z0-9_-]{25,60}$/.test(trimmed);
    const imageUrl = isDriveId ? `https://lh3.googleusercontent.com/d/${trimmed}` : trimmed;
    const newSlide: HeroSlide = {
      id: `ALB_${Date.now()}`,
      imageUrl,
      order: heroSlides.length + 1,
      fileName: `Slaid ${heroSlides.length + 1}`,
      createdAt: new Date().toISOString(),
    };
    const updated = [...heroSlides, newSlide];
    setHeroSlides(updated);
    await saveHeroAlbum(updated);
  };

  const handleAddHeroSlide = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const uploaded = await handleFileUpload(file);
    if (uploaded) {
      const newSlide: HeroSlide = {
        id: `ALB_${Date.now()}`,
        imageUrl: `https://lh3.googleusercontent.com/d/${uploaded.fileId}`,
        order: heroSlides.length + 1,
        fileName: file.name.replace(/\.[^/.]+$/, ''),
        createdAt: new Date().toISOString(),
      };

      const updated = [...heroSlides, newSlide];
      setHeroSlides(updated);
      await saveHeroAlbum(updated);
    }
  };

  const handleDeleteHeroSlide = async (id: string) => {
    const updated = heroSlides.filter((s) => s.id !== id).map((s, idx) => ({ ...s, order: idx + 1 }));
    setHeroSlides(updated);
    await saveHeroAlbum(updated);
  };

  const saveHeroAlbum = async (slides: HeroSlide[]) => {
    try {
      const res = await fetch('/api/admin/hero-album', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: slides }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Album berjaya dikemaskini.');
      }
    } catch {
      showToast('Gagal mengemas kini album.', 'error');
    }
  };

  // --- CRUD: Sector Stats Cards ---
  const handleUpdateSectorStatField = <K extends keyof SectorStatCard>(
    index: number,
    field: K,
    value: SectorStatCard[K]
  ) => {
    setSectorStats((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddSectorStat = () => {
    if (sectorStats.length >= 6) {
      showToast('Maksimum 6 kad statistik dibenarkan.', 'error');
      return;
    }
    const newCard: SectorStatCard = {
      id: `stat_${Date.now()}`,
      badge: 'Kategori Data',
      badgeHighlight: false,
      value: '0%',
      unit: 'Unit',
      title: 'Kad Statistik Baharu',
      description: 'Penerangan ringkas bagi data atau pencapaian sektor.',
      icon: 'trending-up',
      linkLabel: 'Lihat Dokumen',
      documentTitle: 'Dokumen Statistik Sektor',
      documentFileId: '',
      documentCategory: 'Data & Laporan Sektor',
      order: sectorStats.length + 1,
    };
    setSectorStats((prev) => [...prev, newCard]);
  };

  const handleRemoveSectorStat = (index: number) => {
    if (sectorStats.length <= 1) {
      showToast('Sekurang-kurangnya 1 kad statistik diperlukan.', 'error');
      return;
    }
    setSectorStats((prev) =>
      prev.filter((_, i) => i !== index).map((item, idx) => ({ ...item, order: idx + 1 }))
    );
  };

  const handleMoveSectorStat = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= sectorStats.length) return;
    setSectorStats((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next.map((item, idx) => ({ ...item, order: idx + 1 }));
    });
  };

  const handleSaveSectorStats = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingStats(true);
    try {
      const res = await fetch('/api/admin/sector-stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cards: sectorStats.map((item, idx) => ({ ...item, order: idx + 1 })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menyimpan kad statistik.');
      }
      setSectorStats(data.data);
      showToast('Kad Data & Statistik Sektor berjaya dikemaskini!');
    } catch (err: unknown) {
      showToast(getErrorMessage(err) || 'Gagal mengemas kini kad statistik.', 'error');
    } finally {
      setIsSavingStats(false);
    }
  };

  const handleResetDefaultStats = () => {
    if (!confirm('Pulihkan tetapan asal 3 kad statistik (IPPK, Gred Purata SPM, Purata Lulus)?')) return;
    setSectorStats(initialSectorStats);
    showToast('Tetapan asal dipulihkan. Tekan "Simpan Perubahan" untuk menyimpan.');
  };

  // --- CRUD: Units ---
  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit?.unitId || !editingUnit?.unitName) return;

    try {
      const res = await fetch('/api/admin/units', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingUnit),
      });

      const resData = await res.json();
      if (resData.success) {
        showToast('Unit berjaya disimpan.');
        setEditingUnit(null);
        const refetch = await fetch('/api/admin/units').then((r) => r.json());
        if (refetch.success) setUnits(refetch.data);
      } else {
        showToast(resData.error || 'Gagal menyimpan unit.', 'error');
      }
    } catch {
      showToast('Gagal menyimpan unit.', 'error');
    }
  };

  const handleDeleteUnit = async (unitId: string) => {
    if (!confirm(`Nyahaktifkan unit '${unitId}'?`)) return;
    try {
      const res = await fetch(`/api/admin/units/${unitId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Unit dinyahaktifkan.');
        setUnits((prev) => prev.filter((u) => u.unitId !== unitId));
      } else {
        showToast(data.error || 'Gagal menyahaktifkan unit.', 'error');
      }
    } catch {
      showToast('Gagal menyahaktifkan unit.', 'error');
    }
  };

  // --- CRUD: Unit Content ---
  const handleSaveUnitContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContent?.title) return;

    try {
      const payload = { ...editingContent, unitId: selectedUnitIdForContent };
      const res = await fetch('/api/admin/units/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (resData.success) {
        showToast('Kandungan disimpan.');
        setEditingContent(null);
        loadUnitContent(selectedUnitIdForContent);
      } else {
        showToast(resData.error || 'Gagal menyimpan kandungan.', 'error');
      }
    } catch {
      showToast('Gagal menyimpan kandungan.', 'error');
    }
  };

  const handleDeleteUnitContent = async (contentId: string) => {
    try {
      const res = await fetch(`/api/admin/units/content/${contentId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Kandungan dipadam.');
        setUnitContentList((prev) => prev.filter((c) => c.contentId !== contentId));
      } else {
        showToast(data.error || 'Gagal memadam.', 'error');
      }
    } catch {
      showToast('Gagal memadam.', 'error');
    }
  };

  // --- CRUD: Employees ---
  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee?.name || !editingEmployee?.position) return;

    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEmployee),
      });

      const resData = await res.json();
      if (resData.success) {
        showToast('Maklumat pegawai disimpan.');
        setEditingEmployee(null);
        const refetch = await fetch('/api/admin/employees').then((r) => r.json());
        if (refetch.success) setEmployees(refetch.data);
      } else {
        showToast(resData.error || 'Gagal menyimpan maklumat pegawai.', 'error');
      }
    } catch {
      showToast('Gagal menyimpan maklumat pegawai.', 'error');
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!confirm('Nyahaktifkan pegawai ini?')) return;
    try {
      const res = await fetch(`/api/admin/employees/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Pegawai dinyahaktifkan.');
        setEmployees((prev) => prev.filter((e) => e.employeeId !== id));
      }
    } catch {
      showToast('Gagal menyahaktifkan.', 'error');
    }
  };

  // --- CRUD: Documents ---
  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDocument?.title || !editingDocument?.fileId) return;

    try {
      const res = await fetch('/api/admin/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingDocument),
      });

      const resData = await res.json();
      if (resData.success) {
        showToast('Dokumen disimpan.');
        setEditingDocument(null);
        const refetch = await fetch('/api/admin/documents').then((r) => r.json());
        if (refetch.success) setDocuments(refetch.data);
      }
    } catch {
      showToast('Gagal menyimpan dokumen.', 'error');
    }
  };

  const handleDeleteDocument = async (id: string) => {
    if (!confirm('Padam rekod dokumen ini?')) return;
    try {
      const res = await fetch(`/api/admin/documents/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Dokumen dipadam.');
        setDocuments((prev) => prev.filter((d) => d.documentId !== id));
      }
    } catch {
      showToast('Gagal memadam.', 'error');
    }
  };

  const handleSyncDrive = async () => {
    setIsSyncingDrive(true);
    try {
      const res = await fetch('/api/admin/sync-drive', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Penyelarasan Google Drive selesai.');
        const refetch = await fetch('/api/admin/documents').then((r) => r.json());
        if (refetch.success) setDocuments(refetch.data);
      } else {
        showToast(data.error || 'Penyelarasan gagal.', 'error');
      }
    } catch {
      showToast('Ralat sambungan pelayan.', 'error');
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleRunSetup = async () => {
    try {
      const res = await fetch('/api/admin/system-setup', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Persediaan sistem berjaya disahkan.');
        loadAllData();
      }
    } catch {
      showToast('Ralat semasa menjalankan setup.', 'error');
    }
  };

  // Auth Guard Screen
  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white space-y-4">
        <Loader2 className="w-10 h-10 animate-spin text-gov-gold-400" />
        <p className="text-sm font-semibold tracking-wide">Mengesahkan sesi pentadbir...</p>
      </div>
    );
  }

  if (isAuthenticated === false) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-gov-navy-950 flex flex-col items-center justify-center p-4">
        <div className="bg-white dark:bg-gov-navy-900 rounded-3xl p-8 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
            Akses Pentadbir Sahaja
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sila kembali ke laman utama dan log masuk dengan kelayakan pentadbir yang sah.
          </p>
          <div className="pt-4">
            <Link
              href="/"
              className="inline-flex items-center space-x-2 px-6 py-2.5 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-sm shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Laman Utama</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-gov-navy-950 text-slate-800 dark:text-slate-100">
      {/* Top Admin Bar */}
      <header className="sticky top-0 z-40 bg-gov-navy-900 text-white shadow-md border-b border-gov-navy-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Link
              href="/"
              className="p-1.5 rounded-lg bg-gov-navy-800 hover:bg-gov-navy-700 text-slate-300 transition-colors"
              title="Kembali ke Portal Awam"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-6 h-6 text-gov-gold-400" />
              <h1 className="font-serif text-lg sm:text-xl font-bold tracking-tight">
                Panel Pengurusan E-SPb PPDB
              </h1>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={handleLogout}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-semibold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Keluar</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation Ribbon */}
        <div className="bg-gov-navy-950 border-t border-gov-navy-800 overflow-x-auto">
          <div className="max-w-7xl mx-auto px-4 flex space-x-1">
            {(
              [
                { id: 'hebahan', label: 'Hebahan', icon: Bell },
                { id: 'album', label: 'Hero Album', icon: ImageIcon },
                { id: 'stats', label: 'Data & Statistik', icon: BarChart3 },
                { id: 'units', label: 'Unit Sektor', icon: GraduationCap },
                { id: 'content', label: 'Kandungan Unit', icon: Layers },
                { id: 'employees', label: 'Pegawai & Staf', icon: Users },
                { id: 'documents', label: 'Dokumen & Modul', icon: FileText },
                { id: 'system', label: 'Sistem & Audit', icon: Activity },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${isActive
                    ? 'border-gov-gold-400 text-gov-gold-400 bg-gov-navy-900/60'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Floating Toast Notification */}
      {feedback && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-xl flex items-center space-x-2.5 text-sm font-semibold animate-in slide-in-from-bottom-3 ${feedback.type === 'success'
            ? 'bg-emerald-600 text-white'
            : 'bg-red-600 text-white'
            }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Tab Viewport */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* TAB 1: HEBAHAN */}
        {activeTab === 'hebahan' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Pengurusan Hebahan Rasmi
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Tambah, sunting, dan padam notis atau pekeliling yang dipaparkan di portal awam.
                </p>
              </div>
              <button
                onClick={() =>
                  setEditingAnnouncement({
                    category: 'Hebahan',
                    date: new Date().toISOString().split('T')[0],
                  })
                }
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs sm:text-sm shadow-xs transition-all w-fit"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Hebahan Baharu</span>
              </button>
            </div>

            {/* Inline Editor Form */}
            {editingAnnouncement && (
              <div className="bg-white dark:bg-gov-navy-900 p-6 rounded-2xl border border-gov-gold-500/40 shadow-md animate-in fade-in duration-150">
                <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4">
                  {editingAnnouncement.id ? 'Sunting Hebahan' : 'Tambah Hebahan Baharu'}
                </h3>
                <form onSubmit={handleSaveAnnouncement} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Tarikh
                      </label>
                      <input
                        type="date"
                        required
                        value={editingAnnouncement.date || ''}
                        onChange={(e) =>
                          setEditingAnnouncement({ ...editingAnnouncement, date: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Kategori
                      </label>
                      <select
                        value={editingAnnouncement.category || 'Hebahan'}
                        onChange={(e) =>
                          setEditingAnnouncement({ ...editingAnnouncement, category: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      >
                        <option value="Rasmi">Rasmi</option>
                        <option value="Program">Program</option>
                        <option value="Hebahan">Hebahan</option>
                        <option value="Pekeliling">Pekeliling</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Pautan Luaran (Pilihan)
                      </label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={editingAnnouncement.link || ''}
                        onChange={(e) =>
                          setEditingAnnouncement({ ...editingAnnouncement, link: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Tajuk Hebahan
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Tajuk hebahan rasmi..."
                      value={editingAnnouncement.title || ''}
                      onChange={(e) =>
                        setEditingAnnouncement({ ...editingAnnouncement, title: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Ringkasan / Kandungan Penuh
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Masukkan maklumat hebahan..."
                      value={editingAnnouncement.summary || ''}
                      onChange={(e) =>
                        setEditingAnnouncement({ ...editingAnnouncement, summary: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                    />
                  </div>

                  {/* Image upload & Google Drive ID */}
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Imej Hebahan (ID Fail Google Drive / URL / Muat Naik Fail)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                      <input
                        type="text"
                        placeholder="Tampal ID fail Google Drive (cth: 1uM0wo3a7aAZKBZn6RHkFjF8PtyXwGSQL) atau URL imej"
                        value={editingAnnouncement.imageUrl || ''}
                        onChange={(e) =>
                          setEditingAnnouncement({
                            ...editingAnnouncement,
                            imageUrl: e.target.value,
                          })
                        }
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <label
                          className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs transition-colors cursor-pointer shadow-xs ${isUploading ? 'opacity-50 pointer-events-none' : ''
                            }`}
                        >
                          {isUploading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{isUploading ? 'Memuat naik...' : 'Pilih Fail'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploading}
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const res = await handleFileUpload(file);
                                if (res) {
                                  setEditingAnnouncement({
                                    ...editingAnnouncement,
                                    imageUrl: `https://lh3.googleusercontent.com/d/${res.fileId}`,
                                  });
                                }
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                        <a
                          href="https://drive.google.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors shrink-0 border border-slate-200 dark:border-slate-700"
                          title="Buka Google Drive untuk memuat naik imej"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-gov-gold-500" />
                          <span>Buka Drive</span>
                        </a>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block leading-relaxed">
                      Kaedah 1: Klik <strong>&quot;Pilih Fail&quot;</strong> untuk muat naik terus &bull; Kaedah 2: Klik <strong>&quot;Buka Drive&quot;</strong>, muat naik imej, pastikan perkongsian <em>&quot;Anyone with the link can view&quot;</em>, dan tampal ID fail di sini.
                    </span>

                    {editingAnnouncement.imageUrl && (
                      <div className="mt-2.5 flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={getOptimizedImageUrl(editingAnnouncement.imageUrl)}
                            alt="Pratonton Imej Hebahan"
                            className="w-16 h-12 object-cover rounded-md border border-slate-200 dark:border-slate-700 bg-slate-800 shrink-0"
                            onError={(e) => {
                              const target = e.currentTarget;
                              const driveId = extractGoogleDriveFileId(editingAnnouncement.imageUrl);
                              if (driveId && !target.dataset.triedFallback) {
                                target.dataset.triedFallback = 'true';
                                target.src = `https://lh3.googleusercontent.com/d/${driveId}`;
                              } else {
                                target.style.display = 'none';
                              }
                            }}
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>Imej dikesan &amp; sedia disimpan</span>
                            </span>
                            <span className="text-[10px] text-slate-400 truncate max-w-xs">
                              {editingAnnouncement.imageUrl}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAnnouncement({
                              ...editingAnnouncement,
                              imageUrl: '',
                            })
                          }
                          className="px-2.5 py-1 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors shrink-0"
                          title="Padam imej hebahan"
                        >
                          Padam Imej
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingAnnouncement(null)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 text-xs font-bold shadow-sm"
                    >
                      Simpan Hebahan
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Announcements Table */}
            <div className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-gov-navy-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Tarikh</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Tajuk</th>
                      <th className="py-3 px-4">Imej</th>
                      <th className="py-3 px-4 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {announcements.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-gov-navy-950/40">
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500">{a.date}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full bg-gov-gold-500/10 text-gov-gold-600 dark:text-gov-gold-400 font-semibold">
                            {a.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white max-w-xs truncate">
                          {a.title}
                        </td>
                        <td className="py-3 px-4">
                          {a.imageUrl ? (
                            <img
                              src={getOptimizedImageUrl(a.imageUrl)}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-md object-cover border border-slate-200"
                            />
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => setEditingAnnouncement(a)}
                            className="p-1 rounded text-slate-500 hover:text-gov-gold-500"
                            title="Sunting"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteAnnouncement(a.id)}
                            className="p-1 rounded text-slate-500 hover:text-red-500"
                            title="Padam"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: HERO ALBUM */}
        {activeTab === 'album' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Pengurusan Album Sorotan Hero
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Slaid banner yang berpusing secara automatik di bahagian atas halaman portal. Saiz disyorkan: <strong>1920 &times; 720 px</strong> (nisbah 8:3 tanpa potongan skrin).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddHeroSlideById}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm border border-slate-200 dark:border-slate-700 transition-all shadow-xs"
                >
                  <Plus className="w-4 h-4 text-gov-gold-500" />
                  <span>Tambah via ID Drive / URL</span>
                </button>
                <a
                  href="https://drive.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-all"
                  title="Buka Google Drive"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-gov-gold-500" />
                  <span>Buka Drive</span>
                </a>
              </div>
            </div>

            {/* Album Slides Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {heroSlides.map((slide, idx) => (
                <div
                  key={slide.id || idx}
                  className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs flex flex-col justify-between"
                >
                  <div className="relative aspect-[1920/720] w-full bg-slate-100 dark:bg-slate-950">
                    <img
                      src={getOptimizedImageUrl(slide.imageUrl)}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=800&q=80';
                      }}
                    />
                    <span className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/60 text-white text-xs font-bold">
                      #{slide.order || idx + 1}
                    </span>
                  </div>
                  <div className="p-3 flex items-center justify-end">
                    <button
                      onClick={() => handleDeleteHeroSlide(slide.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                      title="Padam slaid"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2B: DATA & STATISTIK SEKTOR */}
        {activeTab === 'stats' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Kad Maklumat &amp; Statistik Utama
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Urus paparan ringkasan statistik, pencapaian, atau maklumat rasmi sektor di halaman utama portal.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetDefaultStats}
                  className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Tetapan Asal</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddSectorStat}
                  disabled={sectorStats.length >= 6}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4 h-4 text-gov-gold-500" />
                  <span>Tambah Kad</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSectorStats()}
                  disabled={isSavingStats}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs sm:text-sm shadow-sm transition-colors disabled:opacity-60"
                >
                  {isSavingStats ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{isSavingStats ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveSectorStats} className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {sectorStats.map((card, idx) => (
                  <div
                    key={card.id || idx}
                    className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-3.5"
                  >
                    {/* Card Header */}
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <span className="text-xs font-bold text-gov-gold-600 dark:text-gov-gold-400">
                        Kad #{idx + 1}
                      </span>
                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() => handleMoveSectorStat(idx, 'up')}
                          disabled={idx === 0}
                          className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40"
                          title="Alih ke kiri"
                        >
                          &larr;
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveSectorStat(idx, 'down')}
                          disabled={idx === sectorStats.length - 1}
                          className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40"
                          title="Alih ke kanan"
                        >
                          &rarr;
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSectorStat(idx)}
                          disabled={sectorStats.length <= 1}
                          className="p-1 rounded text-slate-400 hover:text-red-500 disabled:opacity-40"
                          title="Padam kad"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 1. Tajuk */}
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Tajuk
                      </label>
                      <input
                        type="text"
                        required
                        value={card.title}
                        onChange={(e) => handleUpdateSectorStatField(idx, 'title', e.target.value)}
                        placeholder="cth: Laporan Tahunan / Statistik Daerah"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>

                    {/* 2. Paparan Utama & Label Tambahan */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                          Paparan Utama (Pilihan)
                        </label>
                        <input
                          type="text"
                          value={card.value}
                          onChange={(e) => handleUpdateSectorStatField(idx, 'value', e.target.value)}
                          placeholder="cth: 2026 / 48 / Aktif"
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs font-bold focus:border-gov-gold-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                          Keterangan Nilai (Pilihan)
                        </label>
                        <input
                          type="text"
                          value={card.unit}
                          onChange={(e) => handleUpdateSectorStatField(idx, 'unit', e.target.value)}
                          placeholder="cth: Sekolah / Daerah"
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* 3. Kategori */}
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Kategori (Pilihan)
                      </label>
                      <input
                        type="text"
                        value={card.badge}
                        onChange={(e) => handleUpdateSectorStatField(idx, 'badge', e.target.value)}
                        placeholder="cth: Pengurusan / Statistik / Kurikulum"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>

                    {/* 4. Huraian */}
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Huraian Ringkas
                      </label>
                      <textarea
                        rows={2}
                        value={card.description}
                        onChange={(e) =>
                          handleUpdateSectorStatField(idx, 'description', e.target.value)
                        }
                        placeholder="Ringkasan formal maklumat atau statistik..."
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>

                    {/* 5. Lampiran / Pautan */}
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Lampiran / Pautan (Pilihan)
                      </label>
                      <input
                        type="text"
                        value={card.documentFileId}
                        onChange={(e) =>
                          handleUpdateSectorStatField(idx, 'documentFileId', e.target.value)
                        }
                        placeholder="ID Drive atau URL pautan..."
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs font-mono focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>

                    {/* Optional Advanced Settings (Collapsed by default) */}
                    <details className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <summary className="cursor-pointer text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-gov-gold-500 select-none">
                        Tetapan Lanjutan (Ikon &amp; Label)
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                            Ikon
                          </label>
                          <select
                            value={card.icon}
                            onChange={(e) => handleUpdateSectorStatField(idx, 'icon', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                          >
                            <option value="file-spreadsheet">Dokumen / Laporan</option>
                            <option value="graduation-cap">Akademik / Latihan</option>
                            <option value="award">Pengiktirafan / Kualiti</option>
                            <option value="trending-up">Prestasi / Trend</option>
                            <option value="bar-chart">Statistik / Data</option>
                            <option value="check-circle">Pengesahan / Status</option>
                            <option value="book-open">Rujukan / Panduan</option>
                            <option value="users">Organisasi / Warga</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold mb-1 text-slate-600 dark:text-slate-300">
                            Tajuk Lampiran
                          </label>
                          <input
                            type="text"
                            value={card.documentTitle}
                            onChange={(e) =>
                              handleUpdateSectorStatField(idx, 'documentTitle', e.target.value)
                            }
                            placeholder="Tajuk fail apabila dibuka"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                          />
                        </div>

                        <label className="inline-flex items-center space-x-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={Boolean(card.badgeHighlight)}
                            onChange={(e) =>
                              handleUpdateSectorStatField(idx, 'badgeHighlight', e.target.checked)
                            }
                            className="rounded border-slate-300 text-gov-gold-500 focus:ring-gov-gold-500"
                          />
                          <span>Serlahkan kategori dengan warna emas</span>
                        </label>
                      </div>
                    </details>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSavingStats}
                  className="inline-flex items-center space-x-2 px-6 py-2.5 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-sm shadow-sm transition-colors disabled:opacity-60"
                >
                  {isSavingStats ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{isSavingStats ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: UNITS */}
        {activeTab === 'units' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Pengurusan Unit & Sektor
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Daftar unit, kemas kini perincian kod, ikon, dan pautan Google Drive masing-masing.
                </p>
              </div>
              <button
                onClick={() =>
                  setEditingUnit({
                    categoryId: 'CAT_SOKONGAN',
                    status: 'active',
                    hasDocuments: true,
                    displayOrder: units.length + 1,
                  })
                }
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs sm:text-sm shadow-xs transition-all w-fit"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Unit Baharu</span>
              </button>
            </div>

            {/* Inline Unit Editor Form */}
            {editingUnit && (
              <div className="bg-white dark:bg-gov-navy-900 p-6 rounded-2xl border border-gov-gold-500/40 shadow-md">
                <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4">
                  {editingUnit.unitId ? 'Sunting Unit' : 'Tambah Unit Baharu'}
                </h3>
                <form onSubmit={handleSaveUnit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        ID Unit (Unik)
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="contoh: unit-bm"
                        value={editingUnit.unitId || ''}
                        onChange={(e) => setEditingUnit({ ...editingUnit, unitId: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Kod Singkatan
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="contoh: BM"
                        value={editingUnit.unitCode || ''}
                        onChange={(e) => setEditingUnit({ ...editingUnit, unitCode: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Kategori Sektor
                      </label>
                      <select
                        value={editingUnit.categoryId || 'CAT_SOKONGAN'}
                        onChange={(e) => setEditingUnit({ ...editingUnit, categoryId: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      >
                        <option value="CAT_SISC">SISC+ (School Improvement Specialist Coaches)</option>
                        <option value="CAT_SOKONGAN">Unit Sokongan & Pengurusan Pembelajaran</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Nama Unit
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="contoh: Unit Bahasa Melayu"
                        value={editingUnit.unitName || ''}
                        onChange={(e) => setEditingUnit({ ...editingUnit, unitName: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Tajuk Penuh
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="contoh: Unit Bahasa Melayu – SISC+ Sektor Pembelajaran"
                        value={editingUnit.title || ''}
                        onChange={(e) => setEditingUnit({ ...editingUnit, title: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Slogan / Tagline
                    </label>
                    <input
                      type="text"
                      placeholder="Slogan atau peranan ringkas..."
                      value={editingUnit.tagline || ''}
                      onChange={(e) => setEditingUnit({ ...editingUnit, tagline: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Foto Tenaga Kerja Unit (1 keping foto: 1920 × 720 px)
                    </label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Tampal ID fail Google Drive (cth: 1XlxEuBMtVqhT0YDyg4NC1g1RPPGLXI7J) atau URL"
                        value={editingUnit.teamPhotoUrl || editingUnit.bannerFileId || ''}
                        onChange={(e) =>
                          setEditingUnit({
                            ...editingUnit,
                            teamPhotoUrl: e.target.value,
                            bannerFileId: e.target.value,
                          })
                        }
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                      <a
                        href={
                          editingUnit.driveFolderId
                            ? `https://drive.google.com/drive/folders/${editingUnit.driveFolderId}`
                            : 'https://drive.google.com'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors shrink-0 border border-slate-200 dark:border-slate-700"
                        title="Buka Google Drive untuk memuat naik foto anda"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-gov-gold-500" />
                        <span>Buka Drive</span>
                      </a>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block leading-relaxed">
                      Langkah: 1) Klik <strong>&quot;Buka Drive&quot;</strong> &amp; muat naik foto anda &bull; 2) Klik kanan fail &rarr; <em>Share</em> (pilih <em>&quot;Anyone with the link can view&quot;</em>) &bull; 3) Salin ID fail (cth: <code>1XlxEuBMtVqhT0YDyg4NC1g1RPPGLXI7J</code>) &bull; 4) Tampal di sini dan klik <strong>&quot;Simpan Unit&quot;</strong>.
                    </span>

                    {(editingUnit.teamPhotoUrl || editingUnit.bannerFileId) && (
                      <div className="mt-2.5 flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800">
                        <img
                          src={getOptimizedImageUrl(editingUnit.teamPhotoUrl || editingUnit.bannerFileId)}
                          alt="Pratonton Foto Unit"
                          className="w-24 h-9 object-cover rounded-md border border-slate-200 dark:border-slate-700 bg-slate-800"
                          onError={(e) => {
                            const target = e.currentTarget;
                            const driveId = extractGoogleDriveFileId(editingUnit.teamPhotoUrl || editingUnit.bannerFileId);
                            if (driveId && !target.dataset.triedFallback) {
                              target.dataset.triedFallback = 'true';
                              target.src = `https://lh3.googleusercontent.com/d/${driveId}`;
                            } else {
                              target.style.display = 'none';
                            }
                          }}
                        />
                        <div className="flex flex-col">
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                            ✓ Foto dikesan &amp; sedia disimpan!
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Format disyorkan: 1920 × 720 piksel.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        ID Folder Google Drive
                      </label>
                      <input
                        type="text"
                        placeholder="contoh: 159M4lHFo2ev-qx5ZgH1LbxIGEKHsgOXE"
                        value={editingUnit.driveFolderId || ''}
                        onChange={(e) =>
                          setEditingUnit({ ...editingUnit, driveFolderId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Pautan Luar (Google Site dll)
                      </label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={editingUnit.externalLink || ''}
                        onChange={(e) =>
                          setEditingUnit({ ...editingUnit, externalLink: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingUnit(null)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 text-xs font-bold"
                    >
                      Simpan Unit
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Units Table */}
            <div className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-gov-navy-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Kod</th>
                      <th className="py-3 px-4">Nama Unit</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Dokumen</th>
                      <th className="py-3 px-4">Folder Drive</th>
                      <th className="py-3 px-4 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {units.map((u) => (
                      <tr key={u.unitId} className="hover:bg-slate-50 dark:hover:bg-gov-navy-950/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {u.unitCode}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                          <div className="flex items-center space-x-2.5">
                            {(u.teamPhotoUrl || u.bannerFileId) && (
                              <img
                                src={getOptimizedImageUrl(u.teamPhotoUrl || u.bannerFileId)}
                                alt=""
                                className="w-8 h-5 object-cover rounded border border-slate-300 dark:border-slate-700 shrink-0 bg-slate-200 dark:bg-slate-800"
                                onError={(e) => {
                                  const target = e.currentTarget;
                                  const driveId = extractGoogleDriveFileId(u.teamPhotoUrl || u.bannerFileId);
                                  if (driveId && !target.dataset.triedFallback) {
                                    target.dataset.triedFallback = 'true';
                                    target.src = `https://lh3.googleusercontent.com/d/${driveId}`;
                                  } else {
                                    target.style.display = 'none';
                                  }
                                }}
                              />
                            )}
                            <span>{u.unitName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {u.categoryId === 'CAT_SISC' ? 'SISC+' : 'Unit Sokongan'}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {u.docsCount || 0} fail
                        </td>
                        <td className="py-3 px-4 text-slate-400 truncate max-w-[140px]">
                          {u.driveFolderId || '-'}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            onClick={() => setEditingUnit(u)}
                            className="p-1 rounded text-slate-500 hover:text-gov-gold-500"
                            title="Sunting"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteUnit(u.unitId)}
                            className="p-1 rounded text-slate-500 hover:text-red-500"
                            title="Nyahaktif"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: UNIT CONTENT */}
        {activeTab === 'content' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Pengurusan Kandungan & Peranan Unit
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Urus senarai fungsi/peranan dan perkhidmatan bimbingan bagi setiap unit.
                </p>
              </div>

              {/* Unit Selector */}
              <div className="flex items-center space-x-3">
                <select
                  value={selectedUnitIdForContent}
                  onChange={(e) => {
                    setSelectedUnitIdForContent(e.target.value);
                    loadUnitContent(e.target.value);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-gov-navy-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold focus:border-gov-gold-500 focus:outline-none"
                >
                  {units.map((u) => (
                    <option key={u.unitId} value={u.unitId}>
                      {u.unitName}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() =>
                    setEditingContent({
                      sectionType: 'responsibility',
                      displayOrder: unitContentList.length + 1,
                    })
                  }
                  className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs sm:text-sm shadow-xs transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Item</span>
                </button>
              </div>
            </div>

            {/* Inline Content Editor */}
            {editingContent && (
              <div className="bg-white dark:bg-gov-navy-900 p-6 rounded-2xl border border-gov-gold-500/40 shadow-md">
                <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4">
                  {editingContent.contentId ? 'Sunting Item Kandungan' : 'Tambah Item Kandungan'}
                </h3>
                <form onSubmit={handleSaveUnitContent} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Jenis Bahagian
                      </label>
                      <select
                        value={editingContent.sectionType || 'responsibility'}
                        onChange={(e) =>
                          setEditingContent({ ...editingContent, sectionType: e.target.value as UnitContent['sectionType'] })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      >
                        <option value="responsibility">Fungsi & Peranan Utama</option>
                        <option value="service">Perkhidmatan & Khidmat Bimbingan</option>
                        <option value="custom">Kandungan Khas</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Susunan (Nombor)
                      </label>
                      <input
                        type="number"
                        value={editingContent.displayOrder || 1}
                        onChange={(e) =>
                          setEditingContent({
                            ...editingContent,
                            displayOrder: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Teks Peranan / Tajuk Kandungan
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Masukkan peranan atau nama perkhidmatan..."
                      value={editingContent.title || ''}
                      onChange={(e) =>
                        setEditingContent({ ...editingContent, title: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingContent(null)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 text-xs font-bold"
                    >
                      Simpan Item
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Content List Table */}
            <div className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-gov-navy-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Susunan</th>
                      <th className="py-3 px-4">Bahagian</th>
                      <th className="py-3 px-4">Kandungan</th>
                      <th className="py-3 px-4 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {unitContentList.map((c) => (
                      <tr key={c.contentId} className="hover:bg-slate-50 dark:hover:bg-gov-navy-950/40">
                        <td className="py-3 px-4 text-slate-400">#{c.displayOrder}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${c.sectionType === 'responsibility'
                              ? 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300'
                              : 'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-300'
                              }`}
                          >
                            {c.sectionType === 'responsibility' ? 'Peranan' : 'Perkhidmatan'}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                          {c.title}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            onClick={() => setEditingContent(c)}
                            className="p-1 rounded text-slate-500 hover:text-gov-gold-500"
                            title="Sunting"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteUnitContent(c.contentId)}
                            className="p-1 rounded text-slate-500 hover:text-red-500"
                            title="Padam"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: EMPLOYEES */}
        {activeTab === 'employees' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Pengurusan Direktori Pegawai
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Daftar pegawai, tetapkan unit sektor, gambar profil dan peranan akses sistem.
                </p>
              </div>
              <button
                onClick={() =>
                  setEditingEmployee({
                    unitId: '',
                    accessRole: 'staff',
                    status: 'active',
                    displayOrder: employees.length + 1,
                  })
                }
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs sm:text-sm shadow-xs transition-all w-fit"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Pegawai Baharu</span>
              </button>
            </div>

            {/* Inline Employee Editor Form */}
            {editingEmployee && (
              <div className="bg-white dark:bg-gov-navy-900 p-6 rounded-2xl border border-gov-gold-500/40 shadow-md">
                <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4">
                  {editingEmployee.employeeId ? 'Sunting Pegawai' : 'Tambah Pegawai Baharu'}
                </h3>
                <form onSubmit={handleSaveEmployee} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Nama Penuh Pegawai
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Nama dan gelaran..."
                        value={editingEmployee.name || ''}
                        onChange={(e) =>
                          setEditingEmployee({ ...editingEmployee, name: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Jawatan / Gelaran
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="contoh: Pegawai SISC+ Bahasa Melayu"
                        value={editingEmployee.position || ''}
                        onChange={(e) =>
                          setEditingEmployee({ ...editingEmployee, position: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Unit Sektor <span className="text-slate-400 font-normal text-[11px]">(Pilihan / Tidak Wajib)</span>
                      </label>
                      <select
                        value={editingEmployee.unitId || ''}
                        onChange={(e) =>
                          setEditingEmployee({ ...editingEmployee, unitId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      >
                        <option value="">-- Tiada Unit / Pengurusan Sektor (Pilihan) --</option>
                        {units.map((u) => (
                          <option key={u.unitId} value={u.unitId}>
                            {u.unitName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        E-mel Rasmi (@moe.gov.my)
                      </label>
                      <input
                        type="email"
                        placeholder="nama@moe.gov.my"
                        value={editingEmployee.email || ''}
                        onChange={(e) =>
                          setEditingEmployee({ ...editingEmployee, email: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Peranan Akses
                      </label>
                      <select
                        value={editingEmployee.accessRole || 'staff'}
                        onChange={(e) =>
                          setEditingEmployee({
                            ...editingEmployee,
                            accessRole: e.target.value as Employee['accessRole'],
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      >
                        <option value="staff">Pegawai / Staf</option>
                        <option value="admin">Pentadbir Sistem (Admin)</option>
                      </select>
                    </div>
                  </div>

                  {/* Photo input */}
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Gambar Profil (ID Fail Google Drive / URL)
                    </label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Tampal ID fail Google Drive (cth: 1aJu8cjo7In9r4i0BS0V9j5gs8hwYddu1) atau URL"
                        value={editingEmployee.photoFileId || editingEmployee.photoUrl || ''}
                        onChange={(e) =>
                          setEditingEmployee({
                            ...editingEmployee,
                            photoFileId: e.target.value,
                            photoUrl: e.target.value,
                          })
                        }
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                      <a
                        href="https://drive.google.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors shrink-0 border border-slate-200 dark:border-slate-700"
                        title="Buka Google Drive"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-gov-gold-500" />
                        <span>Buka Drive</span>
                      </a>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Tampal ID fail foto pegawai (Pastikan tetapan fail: Anyone with link can view). Disyorkan nisbah 1:1.
                    </span>

                    {(editingEmployee.photoFileId || editingEmployee.photoUrl) && (
                      <div className="mt-2.5 flex items-center gap-3 p-2 rounded-xl bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800">
                        <img
                          src={getOptimizedImageUrl(editingEmployee.photoFileId || editingEmployee.photoUrl)}
                          alt="Pratonton Foto Pegawai"
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-800"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                          Foto profil dikesan &amp; sedia disimpan.
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingEmployee(null)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 text-xs font-bold"
                    >
                      Simpan Pegawai
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Employees Table */}
            <div className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-gov-navy-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Nama</th>
                      <th className="py-3 px-4">Jawatan</th>
                      <th className="py-3 px-4">Unit</th>
                      <th className="py-3 px-4">E-mel</th>
                      <th className="py-3 px-4">Peranan</th>
                      <th className="py-3 px-4 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {employees.map((emp) => (
                      <tr key={emp.employeeId} className="hover:bg-slate-50 dark:hover:bg-gov-navy-950/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {emp.name}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {emp.position}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {units.find((u) => u.unitId === emp.unitId)?.unitName ||
                            (emp.unitId ? emp.unitId : <span className="text-slate-400 italic">Tiada Unit / Sektor</span>)}
                        </td>
                        <td className="py-3 px-4 text-slate-500">{emp.email || '-'}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${emp.accessRole === 'admin'
                              ? 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                          >
                            {emp.accessRole}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            onClick={() => setEditingEmployee(emp)}
                            className="p-1 rounded text-slate-500 hover:text-gov-gold-500"
                            title="Sunting"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteEmployee(emp.employeeId)}
                            className="p-1 rounded text-slate-500 hover:text-red-500"
                            title="Padam"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: DOCUMENTS */}
        {activeTab === 'documents' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Pengurusan Dokumen & Repositori Modul
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Muat naik fail terus ke Google Drive unit dan selaraskan pangkalan data dokumen.
                </p>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  onClick={handleSyncDrive}
                  disabled={isSyncingDrive}
                  className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-gov-navy-800 hover:bg-slate-300 dark:hover:bg-gov-navy-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-all disabled:opacity-50"
                  title="Imbas folder Google Drive unit dan masukkan fail yang belum ada dalam rekod"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDrive ? 'animate-spin' : ''}`} />
                  <span>{isSyncingDrive ? 'Menyelaras...' : 'Selaraskan Fail Drive'}</span>
                </button>

                <button
                  onClick={() =>
                    setEditingDocument({
                      unitId: units[0]?.unitId || '',
                      category: 'Dokumen',
                      status: 'active',
                      displayOrder: documents.length + 1,
                    })
                  }
                  className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 font-bold text-xs sm:text-sm shadow-xs transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Dokumen</span>
                </button>
              </div>
            </div>

            {/* Filter by unit */}
            <div className="flex items-center space-x-3">
              <span className="text-xs font-semibold text-slate-500">Tapis Unit:</span>
              <select
                value={selectedDocUnitFilter}
                onChange={(e) => setSelectedDocUnitFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-gov-navy-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
              >
                <option value="all">Semua Unit</option>
                {units.map((u) => (
                  <option key={u.unitId} value={u.unitId}>
                    {u.unitName}
                  </option>
                ))}
              </select>
            </div>

            {/* Inline Document Editor Form */}
            {editingDocument && (
              <div className="bg-white dark:bg-gov-navy-900 p-6 rounded-2xl border border-gov-gold-500/40 shadow-md">
                <h3 className="font-bold text-base text-slate-900 dark:text-white mb-4">
                  {editingDocument.documentId ? 'Sunting Dokumen' : 'Tambah Dokumen Baharu'}
                </h3>
                <form onSubmit={handleSaveDocument} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Unit Pemilik
                      </label>
                      <select
                        value={editingDocument.unitId || ''}
                        onChange={(e) =>
                          setEditingDocument({ ...editingDocument, unitId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      >
                        {units.map((u) => (
                          <option key={u.unitId} value={u.unitId}>
                            {u.unitName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        Kategori Dokumen
                      </label>
                      <input
                        type="text"
                        placeholder="contoh: DSKP, Modul, Borang, Panduan"
                        value={editingDocument.category || 'Dokumen'}
                        onChange={(e) =>
                          setEditingDocument({ ...editingDocument, category: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                        ID Fail Google Drive
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="ID fail Drive..."
                        value={editingDocument.fileId || ''}
                        onChange={(e) =>
                          setEditingDocument({ ...editingDocument, fileId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Tajuk Dokumen
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Tajuk rasmi dokumen..."
                      value={editingDocument.title || ''}
                      onChange={(e) =>
                        setEditingDocument({ ...editingDocument, title: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-gov-navy-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-gov-gold-500 focus:outline-none"
                    />
                  </div>

                  {/* Direct PDF / Document Upload */}
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">
                      Muat Naik Fail Terus ke Google Drive (PDF / Word / Excel)
                    </label>
                    <div className="flex items-center space-x-3">
                      <input
                        type="file"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const unitFolder = units.find(
                              (u) => u.unitId === editingDocument.unitId
                            )?.driveFolderId;
                            const res = await handleFileUpload(file, unitFolder);
                            if (res) {
                              setEditingDocument({
                                ...editingDocument,
                                fileId: res.fileId,
                                fileName: res.fileName,
                                title:
                                  editingDocument.title ||
                                  file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' '),
                              });
                            }
                          }
                        }}
                        className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-gold-500 file:text-gov-navy-950"
                      />
                      {editingDocument.fileName && (
                        <span className="text-xs text-slate-500 truncate max-w-xs">
                          {editingDocument.fileName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingDocument(null)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-gov-gold-500 hover:bg-gov-gold-600 text-gov-navy-950 text-xs font-bold"
                    >
                      Simpan Dokumen
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Documents Table */}
            <div className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-gov-navy-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Tajuk Dokumen</th>
                      <th className="py-3 px-4">Unit</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Saiz</th>
                      <th className="py-3 px-4">Pautan Drive</th>
                      <th className="py-3 px-4 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {documents
                      .filter(
                        (d) => selectedDocUnitFilter === 'all' || d.unitId === selectedDocUnitFilter
                      )
                      .map((doc) => (
                        <tr key={doc.documentId} className="hover:bg-slate-50 dark:hover:bg-gov-navy-950/40">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white max-w-xs truncate">
                            {doc.title}
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {units.find((u) => u.unitId === doc.unitId)?.unitName || doc.unitId}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-gov-gold-500/10 text-gov-gold-600 dark:text-gov-gold-400 font-semibold">
                              {doc.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-400">{doc.fileSize}</td>
                          <td className="py-3 px-4">
                            <a
                              href={`https://drive.google.com/file/d/${doc.fileId}/preview`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-gov-gold-600 hover:underline inline-flex items-center space-x-1"
                            >
                              <span>Buka Fail</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <button
                              onClick={() => setEditingDocument(doc)}
                              className="p-1 rounded text-slate-500 hover:text-gov-gold-500"
                              title="Sunting"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteDocument(doc.documentId)}
                              className="p-1 rounded text-slate-500 hover:text-red-500"
                              title="Padam"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: SYSTEM & AUDIT */}
        {activeTab === 'system' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Status Sistem & Log Audit
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Gambaran keseluruhan pangkalan data dan rekod aktiviti keselamatan portal.
              </p>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-gov-navy-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-slate-400 font-semibold uppercase">Unit Sektor</span>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  {systemInfo?.unitCount || units.length}
                </p>
              </div>
              <div className="bg-white dark:bg-gov-navy-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-slate-400 font-semibold uppercase">Pegawai & Staf</span>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  {systemInfo?.employeeCount || employees.length}
                </p>
              </div>
              <div className="bg-white dark:bg-gov-navy-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-slate-400 font-semibold uppercase">Fail Dokumen</span>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  {systemInfo?.documentCount || documents.length}
                </p>
              </div>
              <div className="bg-white dark:bg-gov-navy-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-slate-400 font-semibold uppercase">Hebahan Aktif</span>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  {systemInfo?.announcementCount || announcements.length}
                </p>
              </div>
            </div>

            {/* System Setup Box */}
            <div className="bg-white dark:bg-gov-navy-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Persediaan Folder Google Drive & Database
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Mengesahkan folder 01_Pangkalan_Data, 02_Unit_Sektor, 03_Hebahan, dan spreadsheet utama.
                </p>
              </div>
              <button
                onClick={handleRunSetup}
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-gov-gold-500 text-white dark:text-gov-navy-950 font-bold text-xs"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Sahkan & Selaraskan Struktur</span>
              </button>
            </div>

            {/* Audit Log Table */}
            <div className="bg-white dark:bg-gov-navy-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      Log Audit Terkini (SHEET_AUDIT_LOG)
                    </h3>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Langsung (Live Google Sheets)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Memaparkan rekod aktiviti terus daripada helaian rasmi &apos;Audit Log&apos; Google Sheets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshAuditLogs}
                  disabled={isRefreshingLogs}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors disabled:opacity-50 shrink-0 w-fit"
                  title="Muat semula log audit dari Google Sheets"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingLogs ? 'animate-spin text-gov-gold-500' : ''}`} />
                  <span>{isRefreshingLogs ? 'Menyemak...' : 'Muat Semula'}</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-gov-navy-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Masa (Timestamp)</th>
                      <th className="py-3 px-4">Tindakan</th>
                      <th className="py-3 px-4">Pengguna</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Perincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs">
                    {(systemInfo?.auditLogs || []).map((log, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-gov-navy-950/40">
                        <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                          {log.timestamp ? new Date(log.timestamp).toLocaleString('ms-MY') : '-'}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-gov-gold-600 dark:text-gov-gold-400 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {log.user}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${log.status === 'SUCCESS'
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300'
                              : 'bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-300'
                              }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 font-sans truncate max-w-sm">
                          {log.details}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
