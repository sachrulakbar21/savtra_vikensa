/**
- VIKENSA TRANS INVOICE, RECEIPT & FLEET MAINTENANCE GENERATOR
- Cloud Database & Auth Powered by Supabase
 */

'use strict';

// ============================================================================
// 1. KONFIGURASI SUPABASE & PROFIL ADMIN
// ============================================================================
const SUPABASE_URL = 'https://yehbvxlweubnidgazvuy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_YYeS4R0-r__cJGeTJyaQMA_Zvvutlz-';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const FLEET_UNITS = [
  'Toyota Hiace Commuter 14 Seat (V001)',
  'Toyota Hiace Commuter 14 Seat (V002)',
  'Wuling Confero 7 Seat',
  'Suzuki Ertiga 7 Seat'
];

const DEFAULT_SETTINGS = {
  prefix: 'VKS/KWT',
  invoicePrefix: 'VKS/INV',
  city: 'Cianjur',
  signerName: 'Admin Operasional',
  companyContact: 'Premium Transportation & Hiace Rental • Cianjur, Jawa Barat',
  bankInfo: 'Transfer Resmi: BCA 1234567890 a.n. Vikensa Trans'
};

const ADMIN_PROFILES = {
  'irman@vikensatrans.com': {
    signerName: 'Irman',
    bankInfo: 'Transfer Resmi: BCA 3480789694 a.n. MUHAMMAD IRMAN NATADIRJA',
    companyContact: 'Premium Transportation & Hiace Rental • Cianjur, Jawa Barat'
  },
  'sachrul@vikensatrans.com': {
    signerName: 'Sachrul',
    bankInfo: 'Transfer Resmi: BCA 3480778625 a.n. MOCH SACHRUL AKBAR RAMADHAN',
    companyContact: 'Premium Transportation & Hiace Rental • Cianjur, Jawa Barat'
  }
};

const DEFAULT_COMPLIANCE = {
  'Toyota Hiace Commuter 14 Seat (V001)': { plate: '-', taxDate: '', kirDate: '' },
  'Toyota Hiace Commuter 14 Seat (V002)': { plate: '-', taxDate: '', kirDate: '' },
  'Wuling Confero 7 Seat': { plate: '-', taxDate: '', kirDate: '' },
  'Suzuki Ertiga 7 Seat': { plate: '-', taxDate: '', kirDate: '' }
};

const ROUTE_META = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Ringkasan operasional, tagihan invoice & kwitansi armada'
  },
  'create-invoice': {
    title: 'Buat Invoice Tagihan',
    subtitle: 'Penerbitan faktur tagihan sebelum pembayaran diterima'
  },
  'invoice-history': {
    title: 'Riwayat Invoice',
    subtitle: 'Kelola faktur tagihan, kirim PDF ke WA & konversi ke Kwitansi'
  },
  'create-receipt': {
    title: 'Buat Kwitansi',
    subtitle: 'Bukti sah penerimaan uang masuk (DP maupun Pelunasan)'
  },
  history: {
    title: 'Riwayat Kwitansi',
    subtitle: 'Arsip digital seluruh kwitansi pembayaran resmi'
  },
  maintenance: {
    title: 'Perawatan Armada',
    subtitle: 'Catat servis berkala, target kilometer berikutnya & pengingat pajak/KIR'
  },
  schedules: {
    title: 'Jadwal Booking',
    subtitle: 'Input tanggal & jadwal booking armada agar tampil di kalender Dashboard'
  },
  calculator: {
    title: 'Kalkulator Tarif',
    subtitle: 'Hitung estimasi biaya sewa armada, DP & kirim langsung ke Invoice/Kwitansi'
  },
  tariffs: {
    title: 'Daftar Tarif',
    subtitle: 'Kelola master harga sewa unit armada per paket/rute di Supabase'
  },
  settings: {
    title: 'Pengaturan',
    subtitle: 'Konfigurasi identitas perusahaan, backup data & format penomoran'
  }
};

let appState = {
  receipts: [],
  invoices: [],
  maintenanceLogs: [],
  tariffs: [],
  compliance: JSON.parse(JSON.stringify(DEFAULT_COMPLIANCE)),
  settings: { ...DEFAULT_SETTINGS },
  activeModalDoc: null,
  currentRoute: 'dashboard'
};

function escapeHTMLText(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJSString(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"');
}

function applyLoggedInAdminProfile(user) {
  const email = (user?.email || '').trim().toLowerCase();
  const profile = email ? ADMIN_PROFILES[email] : null;

  if (profile) {
    appState.settings = {
      ...appState.settings,
      signerName: profile.signerName || appState.settings.signerName,
      bankInfo: profile.bankInfo || appState.settings.bankInfo,
      companyContact: profile.companyContact || appState.settings.companyContact
    };
  }
}

// ============================================================================
// 2. CLOUD DATABASE SYNC (SUPABASE READ & WRITE)
// ============================================================================
function mapInvoiceFromDB(row) {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    startDate: row.start_date,
    endDate: row.end_date,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    unit: row.unit,
    duration: row.duration,
    route: row.route,
    rentalFee: Number(row.rental_fee) || 0,
    extraFee: Number(row.extra_fee) || 0,
    totalAmount: Number(row.total_amount) || 0,
    dpPercent: Number(row.dp_percent) || 50,
    dpAmount: Number(row.dp_amount) || 0,
    status: row.status || 'unpaid',
    notes: row.notes || ''
  };
}

function mapInvoiceToDB(item) {
  return {
    id: item.id,
    invoice_number: item.invoiceNumber,
    issue_date: item.issueDate,
    due_date: item.dueDate,
    start_date: item.startDate,
    end_date: item.endDate,
    client_name: item.clientName,
    client_phone: item.clientPhone,
    unit: item.unit,
    duration: item.duration,
    route: item.route,
    rental_fee: Number(item.rentalFee) || 0,
    extra_fee: Number(item.extraFee) || 0,
    total_amount: Number(item.totalAmount) || 0,
    dp_percent: Number(item.dpPercent) || 50,
    dp_amount: Number(item.dpAmount) || 0,
    status: item.status,
    notes: item.notes || ''
  };
}

function mapReceiptFromDB(row) {
  return {
    id: row.id,
    receiptNumber: row.receipt_number,
    date: row.date,
    startDate: row.start_date,
    endDate: row.end_date,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    unit: row.unit,
    duration: row.duration,
    route: row.route,
    totalAmount: Number(row.total_amount) || 0,
    paidAmount: Number(row.paid_amount) || 0,
    status: row.status || 'pending',
    paymentMethod: row.payment_method || 'Transfer Bank',
    notes: row.notes || ''
  };
}

function mapReceiptToDB(item) {
  return {
    id: item.id,
    receipt_number: item.receiptNumber,
    date: item.date,
    start_date: item.startDate,
    end_date: item.endDate,
    client_name: item.clientName,
    client_phone: item.clientPhone,
    unit: item.unit,
    duration: item.duration,
    route: item.route,
    total_amount: Number(item.totalAmount) || 0,
    paid_amount: Number(item.paidAmount) || 0,
    status: item.status,
    payment_method: item.paymentMethod || 'Transfer Bank',
    notes: item.notes || ''
  };
}

function mapMaintFromDB(row) {
  return {
    id: row.id,
    unit: row.fleet_unit ?? row.unit ?? '',
    date: row.service_date ?? row.date ?? '',
    serviceType: row.service_type || '',
    currentKm: Number(row.odometer ?? row.current_km) || 0,
    nextKm: Number(row.next_service_odometer ?? row.next_km) || 0,
    cost: Number(row.cost) || 0,
    notes: row.description ?? row.notes ?? ''
  };
}

function mapMaintToDB(item) {
  return {
    id: item.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    fleet_unit: item.unit,
    service_date: item.date,
    service_type: item.serviceType,
    odometer: Number(item.currentKm) || 0,
    next_service_odometer: Number(item.nextKm) || 0,
    cost: Number(item.cost) || 0,
    description: item.notes || ''
  };
}

function mapTariffFromDB(row) {
  return {
    id: row.id,
    unitName: row.unit_name || row.unit || FLEET_UNITS[0] || '',
    packageName: row.package_name || row.package || 'Paket Sewa',
    duration: row.duration || '1 Hari',
    route: row.route || '-',
    price: Number(row.price) || 0,
    notes: row.notes || ''
  };
}

function mapTariffToDB(item, includeId = false) {
  const payload = {
    unit_name: item.unitName,
    package_name: item.packageName,
    duration: item.duration,
    route: item.route,
    price: Number(item.price) || 0,
    notes: item.notes || '',
    updated_at: new Date().toISOString()
  };
  if (includeId && item.id) {
    payload.id = item.id;
  }
  return payload;
}

async function loadTariffsFromCloud() {
  const { data, error } = await supabaseClient
    .from('tariffs')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('Tabel tariffs belum siap atau error:', error.message);
    appState.tariffs = [];
    return;
  }

  appState.tariffs = (data || []).map(mapTariffFromDB);
}

async function loadStateFromCloud() {
  try {
    const [invRes, recRes, maintRes, compRes, setRes] = await Promise.all([
      supabaseClient.from('invoices').select('*').order('created_at', { ascending: false }),
      supabaseClient.from('receipts').select('*').order('created_at', { ascending: false }),
      supabaseClient.from('maintenance_logs').select('*').order('created_at', { ascending: false }),
      supabaseClient.from('fleet_compliance').select('*'),
      supabaseClient.from('app_settings').select('*').eq('id', 1).maybeSingle()
    ]);

    if (invRes.error) throw invRes.error;
    if (recRes.error) throw recRes.error;
    if (maintRes.error) throw maintRes.error;
    if (compRes.error) throw compRes.error;

    appState.invoices = (invRes.data || []).map(mapInvoiceFromDB);
    appState.receipts = (recRes.data || []).map(mapReceiptFromDB);
    appState.maintenanceLogs = (maintRes.data || []).map(mapMaintFromDB);

    await loadTariffsFromCloud();

    const compMap = JSON.parse(JSON.stringify(DEFAULT_COMPLIANCE));
    (compRes.data || []).forEach((row) => {
      const unitKey = row.fleet_unit || row.unit;
      if (!unitKey) return;

      compMap[unitKey] = {
        plate: row.plate_number || row.plate || '-',
        taxDate: row.tax_expiry || row.stnk_expiry || row.tax_date || '',
        kirDate: row.kir_expiry || row.kir_date || ''
      };
    });
    appState.compliance = compMap;

    const compUnitSelect = document.getElementById('comp-unit');
    if (compUnitSelect && typeof populateComplianceInputs === 'function') {
      populateComplianceInputs(compUnitSelect.value);
    }

    if (setRes.data) {
      appState.settings = {
        prefix: setRes.data.prefix || DEFAULT_SETTINGS.prefix,
        invoicePrefix: setRes.data.invoice_prefix || DEFAULT_SETTINGS.invoicePrefix,
        city: setRes.data.city || DEFAULT_SETTINGS.city,
        signerName: setRes.data.signer_name || DEFAULT_SETTINGS.signerName,
        companyContact: setRes.data.company_contact || DEFAULT_SETTINGS.companyContact,
        bankInfo: setRes.data.bank_info || DEFAULT_SETTINGS.bankInfo
      };
    } else {
      appState.settings = { ...DEFAULT_SETTINGS };
    }
  } catch (error) {
    console.error('Gagal memuat data dari Supabase:', error);
    showToast('Gagal memuat data dari server database.');
  }
}

// ============================================================================
// 3. FORMATTERS, TERBILANG, JADWAL TANGGAL KLIK & PENAMAAN FILE PDF
// ============================================================================
function formatRupiah(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(num);
}

function formatNumberID(num) {
  return new Intl.NumberFormat('id-ID').format(Number(num) || 0);
}

function parseISODate(isoStr) {
  if (!isoStr) return null;
  const parts = String(isoStr).slice(0, 10).split('-');
  if (parts.length !== 3) return null;
  const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return Number.isNaN(dateObj.getTime()) ? null : dateObj;
}

function formatDateID(isoDateString) {
  const dateObj = parseISODate(isoDateString);
  if (!dateObj) return isoDateString || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(dateObj);
}

function formatShortDateID(isoDateString) {
  const dateObj = parseISODate(isoDateString);
  if (!dateObj) return isoDateString || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(dateObj);
}

function getDaysRemaining(targetISO) {
  const target = parseISODate(targetISO);
  if (!target) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((target - today) / msPerDay);
}

function buildAutoScheduleText(startISO, endISO) {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO || startISO);
  if (!start) return '-';

  const effectiveEnd = !end || end < start ? start : end;
  const msPerDay = 1000 * 60 * 60 * 24;
  const diffDays = Math.round((effectiveEnd - start) / msPerDay) + 1;

  const startDay = String(start.getDate()).padStart(2, '0');
  const endDay = String(effectiveEnd.getDate()).padStart(2, '0');
  const startMonth = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(start);
  const endMonth = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(effectiveEnd);
  const startYear = start.getFullYear();
  const endYear = effectiveEnd.getFullYear();

  if (diffDays === 1) return `1 Hari (${startDay} ${startMonth} ${startYear})`;
  if (startYear === endYear && start.getMonth() === effectiveEnd.getMonth()) {
    return `${diffDays} Hari (${startDay} - ${endDay} ${endMonth} ${startYear})`;
  }
  if (startYear === endYear) {
    return `${diffDays} Hari (${startDay} ${startMonth} - ${endDay} ${endMonth} ${startYear})`;
  }
  return `${diffDays} Hari (${startDay} ${startMonth} ${startYear} - ${endDay} ${endMonth} ${endYear})`;
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function terbilang(angka) {
  const n = Math.floor(Math.abs(Number(angka) || 0));
  if (n === 0) return 'Nol Rupiah';

  const satuan = [
    '', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima',
    'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'
  ];

  function konversi(x) {
    if (x < 12) return satuan[x];
    if (x < 20) return konversi(x - 10) + ' Belas';
    if (x < 100) return konversi(Math.floor(x / 10)) + ' Puluh ' + konversi(x % 10);
    if (x < 200) return 'Seratus ' + konversi(x - 100);
    if (x < 1000) return konversi(Math.floor(x / 100)) + ' Ratus ' + konversi(x % 100);
    if (x < 2000) return 'Seribu ' + konversi(x - 1000);
    if (x < 1000000) return konversi(Math.floor(x / 1000)) + ' Ribu ' + konversi(x % 1000);
    if (x < 1000000000) return konversi(Math.floor(x / 1000000)) + ' Juta ' + konversi(x % 1000000);
    if (x < 1000000000000) return konversi(Math.floor(x / 1000000000)) + ' Miliar ' + konversi(x % 1000000000);
    return '';
  }

  return konversi(n).replace(/\s+/g, ' ').trim() + ' Rupiah';
}

function getReceiptStatusMeta(status) {
  switch (status) {
    case 'paid':
      return { label: 'Lunas', stamp: 'LUNAS', className: 'paid' };
    case 'dp':
      return { label: 'DP (Down Payment)', stamp: 'DOWN PAYMENT', className: 'dp' };
    default:
      return { label: 'Menunggu Pelunasan', stamp: 'BELUM LUNAS', className: 'pending' };
  }
}

function getInvoiceStatusMeta(status) {
  switch (status) {
    case 'paid':
      return { label: 'Lunas', stamp: 'LUNAS', className: 'paid' };
    case 'dp_paid':
      return { label: 'DP Sudah Masuk', stamp: 'DP DITERIMA', className: 'dp_paid' };
    default:
      return { label: 'Belum Dibayar', stamp: 'BELUM DIBAYAR', className: 'unpaid' };
  }
}

function generateNextReceiptNumber() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const nextSeq = String(appState.receipts.length + 1).padStart(3, '0');
  return `${appState.settings.prefix}/${year}/${month}/${nextSeq}`;
}

function generateNextInvoiceNumber() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const nextSeq = String(appState.invoices.length + 1).padStart(3, '0');
  return `${appState.settings.invoicePrefix}/${year}/${month}/${nextSeq}`;
}

function buildOfficialPdfFileName(docType, docNumber, clientName) {
  const prefixLabel = docType === 'invoice' ? 'INVOICE' : 'KWITANSI';
  const cleanCode = (docNumber || 'DOKUMEN')
    .replace(/[\/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .toUpperCase();

  const cleanClient = (clientName || 'PENYEWA')
    .replace(/[\/\\:*?"<>|]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 35);

  return `${prefixLabel}_VIKENSA-TRANS_${cleanCode}_${cleanClient}.pdf`;
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 4200);
}

// ============================================================================
// 4. GENERATOR FILE PDF RESMI & WHATSAPP PDF SHARE
// ============================================================================
async function generateDocumentPdfFile(docType, item) {
  if (typeof window.html2pdf !== 'function') {
    throw new Error('Pustaka html2pdf belum termuat.');
  }

  const currentScrollX = window.scrollX;
  const currentScrollY = window.scrollY;
  window.scrollTo(0, 0);

  const overlay = document.createElement('div');
  overlay.style.position = 'fixed';
  overlay.style.top = '0';
  overlay.style.left = '0';
  overlay.style.width = '100vw';
  overlay.style.height = '100vh';
  overlay.style.zIndex = '99999';
  overlay.style.backgroundColor = 'rgba(7, 17, 32, 0.85)';
  overlay.style.overflow = 'auto';

  const wrapper = document.createElement('div');
  wrapper.style.width = '780px';
  wrapper.style.minWidth = '780px';
  wrapper.style.maxWidth = '780px';
  wrapper.style.backgroundColor = '#FFFFFF';
  wrapper.style.margin = '0';
  wrapper.style.padding = '0';
  wrapper.innerHTML = docType === 'invoice' ? buildInvoiceHTML(item) : buildReceiptHTML(item);

  overlay.appendChild(wrapper);
  document.body.appendChild(overlay);

  const targetEl = wrapper.querySelector('.receipt-paper');
  targetEl.style.width = '780px';
  targetEl.style.minWidth = '780px';
  targetEl.style.maxWidth = '780px';
  targetEl.style.boxShadow = 'none';
  targetEl.style.borderRadius = '0';
  targetEl.style.margin = '0';

  const headerEl = targetEl.querySelector('.receipt-header');
  const titleBoxEl = targetEl.querySelector('.receipt-title-box');
  const summaryGridEl = targetEl.querySelector('.receipt-summary-grid');
  const rows = targetEl.querySelectorAll('.receipt-row');
  const seps = targetEl.querySelectorAll('.receipt-field-sep');

  if (headerEl) headerEl.style.flexDirection = 'row';
  if (titleBoxEl) titleBoxEl.style.textAlign = 'right';
  if (summaryGridEl) summaryGridEl.style.gridTemplateColumns = '1.2fr 0.9fr';
  rows.forEach((row) => { row.style.gridTemplateColumns = '135px 12px 1fr'; });
  seps.forEach((sep) => { sep.style.display = 'inline'; });

  const docNum = docType === 'invoice' ? item.invoiceNumber : item.receiptNumber;
  const fileName = buildOfficialPdfFileName(docType, docNum, item.clientName);

  try {
    await new Promise((resolve) => setTimeout(resolve, 180));

    const scale = 2;
    const widthPx = Math.ceil(targetEl.getBoundingClientRect().width);
    const heightPx = Math.ceil(targetEl.getBoundingClientRect().height);

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const safeWidthPx = Math.max(
      Number(widthPx) || 0,
      targetEl ? targetEl.scrollWidth : 0,
      targetEl ? targetEl.offsetWidth : 0,
      794
    );
    const safeHeightPx = Math.max(
      Number(heightPx) || 0,
      targetEl ? targetEl.scrollHeight : 0,
      targetEl ? targetEl.offsetHeight : 0
    );

    const pdfW = safeWidthPx * 0.75;
    const pdfH = (safeHeightPx + 12) * 0.75;

    const worker = window.html2pdf()
      .set({
        margin: 0,
        filename: fileName,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: scale,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#FFFFFF',
          scrollX: 0,
          scrollY: 0,
          x: 0,
          y: 0,
          width: safeWidthPx,
          height: safeHeightPx,
          windowWidth: safeWidthPx,
          windowHeight: safeHeightPx + 40,
          logging: false
        },
        jsPDF: {
          unit: 'pt',
          format: [pdfW, pdfH],
          orientation: pdfW >= pdfH ? 'landscape' : 'portrait'
        },
        pagebreak: { mode: [] }
      })
      .from(targetEl)
      .toImg()
      .toPdf();

    const pdfBlob = await worker.outputPdf('blob');
    return new File([pdfBlob], fileName, { type: 'application/pdf' });
  } finally {
    document.body.removeChild(overlay);
    window.scrollTo(currentScrollX, currentScrollY);
  }
}

async function downloadDocumentAsPDF(docType, item) {
  try {
    showToast(`Menyiapkan PDF ${docType === 'invoice' ? 'Invoice' : 'Kwitansi'} resmi...`);
    const pdfFile = await generateDocumentPdfFile(docType, item);
    const url = URL.createObjectURL(pdfFile);

    const link = document.createElement('a');
    link.href = url;
    link.download = pdfFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    showToast(`PDF berhasil diunduh: ${pdfFile.name}`);
  } catch (err) {
    console.error('Gagal membuat PDF:', err);
    showToast('Gagal membuat PDF otomatis. Gunakan tombol Print -> Save as PDF.');
  }
}

async function sendDocumentPdfToWhatsApp(docType, item) {
  try {
    showToast(`Membuat PDF ${docType === 'invoice' ? 'Invoice' : 'Kwitansi'} untuk WhatsApp...`);
    const pdfFile = await generateDocumentPdfFile(docType, item);

    const rawDigits = (item.clientPhone || '').replace(/\D/g, '');
    let waNumber = '';
    if (rawDigits.startsWith('0')) {
      waNumber = '62' + rawDigits.slice(1);
    } else if (rawDigits.startsWith('62')) {
      waNumber = rawDigits;
    } else if (rawDigits.length > 0) {
      waNumber = '62' + rawDigits;
    }

    let caption = '';
    if (docType === 'invoice') {
      caption =
        `Yth. *${item.clientName}*,\n` +
        `Berikut kami lampirkan dokumen resmi *Invoice Tagihan Vikensa Trans* (*${item.invoiceNumber}*) untuk sewa unit *${item.unit}* (${item.duration}).\n\n` +
        `• *Total Tagihan:* ${formatRupiah(item.totalAmount)}\n` +
        `• *Minimal DP (${item.dpPercent}%):* ${formatRupiah(item.dpAmount)}\n` +
        `• *Jatuh Tempo:* ${formatDateID(item.dueDate)}\n` +
        `• *Rekening Resmi:* ${appState.settings.bankInfo.replace('Transfer Resmi: ', '')}\n\n` +
        `Mohon konfirmasi bukti transfer agar jadwal armada segera kami kunci.\n_Vikensa Trans — Your Journey, Our Priority_`;
    } else {
      const st = getReceiptStatusMeta(item.status);
      caption =
        `Yth. *${item.clientName}*,\n` +
        `Berikut kami lampirkan dokumen resmi *Kwitansi Pembayaran Vikensa Trans* (*${item.receiptNumber}*) dengan status *${st.stamp}* sebesar *${formatRupiah(item.paidAmount)}*.\n\n` +
        `Terima kasih.\n_Vikensa Trans — Your Journey, Our Priority_`;
    }

    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({ title: pdfFile.name, text: caption, files: [pdfFile] });
      showToast('File PDF siap dikirim melalui WhatsApp.');
      return;
    }

    const url = URL.createObjectURL(pdfFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = pdfFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    const encodedCaption = encodeURIComponent(caption);
    const waUrl = waNumber
      ? `https://wa.me/${waNumber}?text=${encodedCaption}`
      : `https://wa.me/?text=${encodedCaption}`;

    showToast(`File "${pdfFile.name}" telah diunduh! Silakan lampirkan pada chat WhatsApp yang terbuka.`);
    setTimeout(() => { window.open(waUrl, '_blank', 'noopener,noreferrer'); }, 650);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    console.error('Gagal mengirim PDF ke WA:', err);
    showToast('Terjadi kendala saat membuat PDF. Silakan coba unduh PDF terlebih dahulu.');
  }
}

// ============================================================================
// 5. EKSPOR CSV & BACKUP / RESTORE JSON
// ============================================================================
function exportReceiptsToCSV() {
  if (appState.receipts.length === 0) {
    showToast('Tidak ada data kwitansi untuk diekspor.');
    return;
  }

  const headers = [
    'Nomor Kwitansi', 'Tanggal', 'Nama Penyewa', 'No Telepon',
    'Unit Armada', 'Durasi / Jadwal', 'Rute Perjalanan',
    'Total Biaya (Rp)', 'Nominal Dibayar (Rp)', 'Sisa Tagihan (Rp)',
    'Status', 'Metode Pembayaran', 'Catatan'
  ];

  const escapeCSV = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = appState.receipts.map((r) => {
    const remaining = Math.max(0, (Number(r.totalAmount) || 0) - (Number(r.paidAmount) || 0));
    const st = getReceiptStatusMeta(r.status);
    return [
      r.receiptNumber, r.date, r.clientName, r.clientPhone,
      r.unit, r.duration, r.route, r.totalAmount, r.paidAmount,
      remaining, st.label, r.paymentMethod, r.notes
    ].map(escapeCSV).join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `Laporan-Kwitansi-VikensaTrans-${getTodayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast('Laporan CSV Kwitansi berhasil diunduh.');
}

function exportInvoicesToCSV() {
  if (appState.invoices.length === 0) {
    showToast('Tidak ada data invoice untuk diekspor.');
    return;
  }

  const headers = [
    'Nomor Invoice', 'Tanggal Terbit', 'Jatuh Tempo', 'Nama Penyewa', 'No Telepon',
    'Unit Armada', 'Jadwal', 'Rute', 'Harga Sewa (Rp)', 'Biaya Tambahan (Rp)',
    'Total Tagihan (Rp)', 'Minimal DP (Rp)', 'Status', 'Catatan'
  ];

  const escapeCSV = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = appState.invoices.map((inv) => {
    const st = getInvoiceStatusMeta(inv.status);
    return [
      inv.invoiceNumber, inv.issueDate, inv.dueDate, inv.clientName, inv.clientPhone,
      inv.unit, inv.duration, inv.route, inv.rentalFee, inv.extraFee,
      inv.totalAmount, inv.dpAmount, st.label, inv.notes
    ].map(escapeCSV).join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `Laporan-Invoice-VikensaTrans-${getTodayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast('Laporan CSV Invoice berhasil diunduh.');
}

function backupDataToJSON() {
  const payload = {
    app: 'VIKENSA TRANS CLOUD BACKUP',
    exportedAt: new Date().toISOString(),
    settings: appState.settings,
    invoices: appState.invoices,
    receipts: appState.receipts,
    maintenanceLogs: appState.maintenanceLogs,
    tariffs: appState.tariffs,
    compliance: appState.compliance
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `Backup-VikensaTrans-${getTodayISO()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast('File cadangan JSON berhasil diunduh.');
}

function handleRestoreJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || !Array.isArray(parsed.receipts)) {
        throw new Error('Format file backup tidak valid.');
      }

      if (!window.confirm('Unggah & pulihkan data backup ini ke Database Cloud?')) return;

      showToast('Mengunggah data ke database cloud...');

      if (parsed.receipts.length > 0) {
        const { error } = await supabaseClient.from('receipts').upsert(parsed.receipts.map(mapReceiptToDB));
        if (error) throw error;
      }
      if (Array.isArray(parsed.invoices) && parsed.invoices.length > 0) {
        const { error } = await supabaseClient.from('invoices').upsert(parsed.invoices.map(mapInvoiceToDB));
        if (error) throw error;
      }
      if (Array.isArray(parsed.maintenanceLogs) && parsed.maintenanceLogs.length > 0) {
        const { error } = await supabaseClient.from('maintenance_logs').upsert(parsed.maintenanceLogs.map(mapMaintToDB));
        if (error) throw error;
      }
      if (Array.isArray(parsed.tariffs) && parsed.tariffs.length > 0) {
        const tariffRows = parsed.tariffs
          .filter((t) => t && t.id)
          .map((t) => mapTariffToDB(mapTariffFromDB(t), true));
        if (tariffRows.length > 0) {
          const { error } = await supabaseClient.from('tariffs').upsert(tariffRows);
          if (error) throw error;
        }
      }
      if (parsed.compliance && typeof parsed.compliance === 'object') {
        const compRows = Object.entries(parsed.compliance)
          .filter(([unitKey]) => Boolean(unitKey))
          .map(([unitKey, comp]) => ({
            id: unitKey,
            fleet_unit: unitKey,
            plate_number: comp?.plate || '-',
            tax_expiry: comp?.taxDate || null,
            stnk_expiry: comp?.taxDate || null,
            kir_expiry: comp?.kirDate || null,
            kir_date: comp?.kirDate || null,
            updated_at: new Date().toISOString()
          }));
        if (compRows.length > 0) {
          const { error } = await supabaseClient
            .from('fleet_compliance')
            .upsert(compRows, { onConflict: 'fleet_unit' });
          if (error) throw error;
        }
      }
      if (parsed.settings && typeof parsed.settings === 'object') {
        const { error } = await supabaseClient.from('app_settings').upsert({
          id: 1,
          prefix: parsed.settings.prefix || DEFAULT_SETTINGS.prefix,
          invoice_prefix: parsed.settings.invoicePrefix || DEFAULT_SETTINGS.invoicePrefix,
          city: parsed.settings.city || DEFAULT_SETTINGS.city,
          signer_name: parsed.settings.signerName || DEFAULT_SETTINGS.signerName,
          company_contact: parsed.settings.companyContact || DEFAULT_SETTINGS.companyContact,
          bank_info: parsed.settings.bankInfo || DEFAULT_SETTINGS.bankInfo
        });
        if (error) throw error;
      }

      await loadStateFromCloud();
      const { data: { user } } = await supabaseClient.auth.getUser();
      applyLoggedInAdminProfile(user);
      populateSettingsForm();
      refreshAllViews();
      resetCreatorForm();
      resetInvoiceForm();
      showToast('Data berhasil dipulihkan ke database cloud.');
    } catch (err) {
      console.error(err);
      alert('Gagal memulihkan file backup ke database.');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

// ============================================================================
// 6. RENDER DASHBOARD, INVOICE TABLE & RECEIPT TABLE
// ============================================================================
function renderHeaderAndIdentity() {
  const dateElement = document.getElementById('current-date-display');
  if (dateElement) {
    dateElement.textContent = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
  }

  const adminNameEl = document.getElementById('header-admin-name');
  if (adminNameEl) adminNameEl.textContent = appState.settings.signerName;

  const receiptBadge = document.getElementById('sidebar-history-count');
  if (receiptBadge) receiptBadge.textContent = appState.receipts.length;

  const invoiceBadge = document.getElementById('sidebar-invoice-count');
  if (invoiceBadge) invoiceBadge.textContent = appState.invoices.length;

  const maintBadge = document.getElementById('sidebar-maint-count');
  if (maintBadge) maintBadge.textContent = appState.maintenanceLogs.length;

  const tariffBadge = document.getElementById('sidebar-tariff-count');
  if (tariffBadge) tariffBadge.textContent = appState.tariffs.length;
}

function renderDashboard() {
  const receipts = appState.receipts;
  const invoices = appState.invoices;
  const maintLogs = appState.maintenanceLogs;

  const paidCount = receipts.filter((r) => r.status === 'paid').length;
  const unpaidInvCount = invoices.filter((i) => i.status !== 'paid').length;

  const totalRevenue = receipts.reduce((sum, item) => sum + (Number(item.paidAmount) || 0), 0);
  const totalReceivable = receipts.reduce(
    (sum, item) => sum + Math.max(0, (Number(item.totalAmount) || 0) - (Number(item.paidAmount) || 0)),
    0
  );
  const totalMaintCost = maintLogs.reduce((sum, item) => sum + (Number(item.cost) || 0), 0);

  document.getElementById('stat-total-receipts').textContent = receipts.length;
  document.getElementById('stat-paid-count-tag').textContent = `${paidCount} Lunas`;
  document.getElementById('stat-total-invoices').textContent = invoices.length;
  document.getElementById('stat-unpaid-inv-tag').textContent = `${unpaidInvCount} Belum Lunas`;
  document.getElementById('stat-total-revenue').textContent = formatRupiah(totalRevenue);
  document.getElementById('stat-receivable-foot').textContent = `Sisa piutang belum lunas: ${formatRupiah(totalReceivable)}`;

  const maintCostEl = document.getElementById('stat-total-maint-cost');
  const maintFootEl = document.getElementById('stat-maint-foot');
  if (maintCostEl) maintCostEl.textContent = formatRupiah(totalMaintCost);
  if (maintFootEl) maintFootEl.textContent = `${maintLogs.length} catatan servis armada`;

  const tbody = document.getElementById('recent-transactions-tbody');
  if (!tbody) return;

  if (receipts.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-table-cell">Belum ada data kwitansi di database. Klik "Buat Kwitansi Baru" untuk memulai.</td></tr>`;
    return;
  }

  tbody.innerHTML = receipts
    .slice(0, 5)
    .map((item) => {
      const st = getReceiptStatusMeta(item.status);
      return `
        <tr>
          <td><span class="receipt-no">${escapeHTMLText(item.receiptNumber)}</span></td>
          <td>
            <div class="client-cell">
              <span class="client-name">${escapeHTMLText(item.clientName)}</span>
              <span class="client-contact">${escapeHTMLText(item.clientPhone)}</span>
            </div>
          </td>
          <td>
            <div class="fleet-cell">
              <span class="fleet-unit">${escapeHTMLText(item.unit)}</span>
              <span class="fleet-route">${escapeHTMLText(item.route)}</span>
            </div>
          </td>
          <td>${escapeHTMLText(formatShortDateID(item.date))}</td>
          <td class="text-right">
            <span class="amount-cell">${formatRupiah(item.paidAmount)}</span>
          </td>
          <td><span class="status-badge ${st.className}">${escapeHTMLText(st.label)}</span></td>
        </tr>
      `;
    })
    .join('');
}

function renderInvoiceTable() {
  const tbody = document.getElementById('invoice-table-tbody');
  if (!tbody) return;

  const query = (document.getElementById('inv-search-input')?.value || '').trim().toLowerCase();
  const statusVal = document.getElementById('inv-status-filter')?.value || 'all';

  const filtered = appState.invoices.filter((item) => {
    const matchesStatus = statusVal === 'all' || item.status === statusVal;
    const matchesQuery =
      !query ||
      item.invoiceNumber.toLowerCase().includes(query) ||
      item.clientName.toLowerCase().includes(query) ||
      item.unit.toLowerCase().includes(query) ||
      item.route.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-table-cell">Belum ada data invoice. Klik "Buat Invoice" untuk menerbitkan tagihan baru.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const st = getInvoiceStatusMeta(item.status);
      const safeId = escapeJSString(item.id);
      return `
        <tr>
          <td><span class="receipt-no">${escapeHTMLText(item.invoiceNumber)}</span></td>
          <td>
            <div class="client-cell">
              <span class="client-name">${escapeHTMLText(item.clientName)}</span>
              <span class="client-contact">${escapeHTMLText(item.clientPhone)}</span>
            </div>
          </td>
          <td>
            <div class="fleet-cell">
              <span class="fleet-unit">${escapeHTMLText(item.unit)}</span>
              <span class="fleet-route">${escapeHTMLText(item.route)}</span>
            </div>
          </td>
          <td>${escapeHTMLText(formatShortDateID(item.dueDate))}</td>
          <td class="text-right">
            <span class="amount-cell">${formatRupiah(item.totalAmount)}</span>
            <span class="sub-amount">DP ${item.dpPercent}%: ${formatRupiah(item.dpAmount)}</span>
          </td>
          <td><span class="status-badge ${st.className}">${escapeHTMLText(st.label)}</span></td>
          <td class="text-right">
            <div class="table-actions">
              <button type="button" class="action-icon-btn convert" title="Konversi ke Kwitansi Pembayaran" onclick="convertInvoiceToReceipt('${safeId}')">
                <i data-lucide="file-check-2"></i>
              </button>
              <button type="button" class="action-icon-btn" title="Pratinjau & Cetak Invoice" onclick="openDocumentModal('invoice', '${safeId}')">
                <i data-lucide="eye"></i>
              </button>
              <button type="button" class="action-icon-btn" title="Unduh PDF Invoice" onclick="downloadDocById('invoice', '${safeId}')">
                <i data-lucide="file-down"></i>
              </button>
              <button type="button" class="action-icon-btn wa" title="Kirim PDF Invoice ke WhatsApp" onclick="shareDocPdfById('invoice', '${safeId}')">
                <i data-lucide="send"></i>
              </button>
              <button type="button" class="action-icon-btn" title="Edit Invoice" onclick="editInvoice('${safeId}')">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="action-icon-btn danger" title="Hapus Invoice" onclick="deleteInvoice('${safeId}')">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  if (window.lucide) window.lucide.createIcons();
}

function renderHistoryTable() {
  const tbody = document.getElementById('history-table-tbody');
  if (!tbody) return;

  const query = (document.getElementById('history-search-input')?.value || '').trim().toLowerCase();
  const statusVal = document.getElementById('history-status-filter')?.value || 'all';

  const filtered = appState.receipts.filter((item) => {
    const matchesStatus = statusVal === 'all' || item.status === statusVal;
    const matchesQuery =
      !query ||
      item.receiptNumber.toLowerCase().includes(query) ||
      item.clientName.toLowerCase().includes(query) ||
      item.unit.toLowerCase().includes(query) ||
      item.route.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-table-cell">Belum ada data kwitansi. Klik "Buat Kwitansi" untuk menerbitkan bukti pembayaran.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const st = getReceiptStatusMeta(item.status);
      const canMarkPaid = item.status !== 'paid';
      const safeId = escapeJSString(item.id);
      return `
        <tr>
          <td><span class="receipt-no">${escapeHTMLText(item.receiptNumber)}</span></td>
          <td>
            <div class="client-cell">
              <span class="client-name">${escapeHTMLText(item.clientName)}</span>
              <span class="client-contact">${escapeHTMLText(item.clientPhone)}</span>
            </div>
          </td>
          <td>
            <div class="fleet-cell">
              <span class="fleet-unit">${escapeHTMLText(item.unit)}</span>
              <span class="fleet-route">${escapeHTMLText(item.route)}</span>
            </div>
          </td>
          <td>${escapeHTMLText(formatShortDateID(item.date))}</td>
          <td class="text-right">
            <span class="amount-cell">${formatRupiah(item.paidAmount)}</span>
            <span class="sub-amount">Total: ${formatRupiah(item.totalAmount)}</span>
          </td>
          <td><span class="status-badge ${st.className}">${escapeHTMLText(st.label)}</span></td>
          <td class="text-right">
            <div class="table-actions">
              <button type="button" class="action-icon-btn" title="Pratinjau & Cetak" onclick="openDocumentModal('receipt', '${safeId}')">
                <i data-lucide="eye"></i>
              </button>
              <button type="button" class="action-icon-btn" title="Unduh File PDF Resmi" onclick="downloadDocById('receipt', '${safeId}')">
                <i data-lucide="file-down"></i>
              </button>
              <button type="button" class="action-icon-btn wa" title="Kirim File PDF ke WhatsApp" onclick="shareDocPdfById('receipt', '${safeId}')">
                <i data-lucide="send"></i>
              </button>
              <button type="button" class="action-icon-btn" title="Edit Kwitansi" onclick="editReceipt('${safeId}')">
                <i data-lucide="pencil"></i>
              </button>
              ${
                canMarkPaid
                  ? `<button type="button" class="action-icon-btn success" title="Tandai Lunas" onclick="markReceiptAsPaid('${safeId}')">
                      <i data-lucide="check-circle-2"></i>
                    </button>`
                  : ''
              }
              <button type="button" class="action-icon-btn danger" title="Hapus Kwitansi" onclick="deleteReceipt('${safeId}')">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  if (window.lucide) window.lucide.createIcons();
}

// ============================================================================
// 7. PERAWATAN ARMADA (CLOUD SYNC)
// ============================================================================
function buildDateReminderBadge(isoDate, labelPrefix) {
  if (!isoDate) return `<span class="kpi-tag">Belum Diatur</span>`;
  const daysLeft = getDaysRemaining(isoDate);
  const formatted = escapeHTMLText(formatShortDateID(isoDate));
  const safePrefix = escapeHTMLText(labelPrefix);

  if (daysLeft < 0) {
    return `<span class="status-badge unpaid">${safePrefix}: Lewat ${Math.abs(daysLeft)} hari (${formatted})</span>`;
  }
  if (daysLeft <= 30) {
    return `<span class="status-badge dp">${safePrefix}: ${daysLeft} hari lagi (${formatted})</span>`;
  }
  return `<span class="status-badge paid">${safePrefix}: Aman (${formatted})</span>`;
}

function renderFleetReminders() {
  const grid = document.getElementById('fleet-reminder-grid');
  if (!grid) return;

  grid.innerHTML = FLEET_UNITS.map((unitName) => {
    const comp = appState.compliance[unitName] || { plate: '-', taxDate: '', kirDate: '' };

    const unitLogs = appState.maintenanceLogs.filter((log) => log.unit === unitName);
    const latestLog = unitLogs[0] || null;

    const kmInfo = latestLog
      ? `KM Terakhir: <strong>${formatNumberID(latestLog.currentKm)} km</strong> • Target Berikutnya: <strong>${formatNumberID(latestLog.nextKm)} km</strong>`
      : 'Belum ada riwayat KM servis';

    return `
      <article class="kpi-card">
        <div class="kpi-header">
          <span class="kpi-label">${escapeHTMLText(unitName)}</span>
          <span class="kpi-tag">${comp.plate && comp.plate !== '-' ? escapeHTMLText(comp.plate) : 'Plat Belum Diisi'}</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px; margin: 10px 0;">
          <div>${buildDateReminderBadge(comp.taxDate, 'Pajak STNK')}</div>
          <div>${buildDateReminderBadge(comp.kirDate, 'Uji KIR')}</div>
        </div>
        <p class="kpi-foot">${kmInfo}</p>
        <button
          type="button"
          class="btn-delete-comp"
          data-unit="${escapeHTMLText(unitName)}"
          style="margin-top: 8px; padding: 6px 10px; border-radius: 6px; border: 1px solid #ef4444; background: transparent; color: #ef4444; cursor: pointer; font-size: 12px;"
        >
          Hapus Data
        </button>
      </article>
    `;
  }).join('');
}

let editingMaintenanceId = null;

function renderMaintenanceTable() {
  const tbody = document.getElementById('maintenance-table-tbody');
  if (!tbody) return;

  const filterUnit = document.getElementById('maint-filter-unit')?.value || 'all';
  const filtered = appState.maintenanceLogs.filter(
    (log) => filterUnit === 'all' || log.unit === filterUnit
  );

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-table-cell">Belum ada catatan servis armada.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((log) => {
      const safeId = escapeJSString(log.id);
      return `
        <tr>
          <td>${escapeHTMLText(formatShortDateID(log.date))}</td>
          <td><strong>${escapeHTMLText(log.unit || '-')}</strong></td>
          <td>
            <div class="fleet-cell">
              <span class="fleet-unit">${escapeHTMLText(log.serviceType || '-')}</span>
              ${log.notes ? `<span class="fleet-route">${escapeHTMLText(log.notes)}</span>` : ''}
            </div>
          </td>
          <td>${formatNumberID(log.currentKm)} km</td>
          <td><span class="status-badge dp">${formatNumberID(log.nextKm)} km</span></td>
          <td class="text-right"><span class="amount-cell">${formatRupiah(log.cost)}</span></td>
          <td class="text-right">
            <button type="button" class="action-icon-btn" title="Edit Catatan Servis" onclick="openEditMaintenanceLog('${safeId}')">
              <i data-lucide="pencil"></i>
            </button>
            <button type="button" class="action-icon-btn danger" title="Hapus Catatan Servis" onclick="deleteMaintenanceLog('${safeId}')">
              <i data-lucide="trash-2"></i>
            </button>
          </td>
        </tr>
      `;
    })
    .join('');

  if (window.lucide) window.lucide.createIcons();
}

window.openEditMaintenanceLog = function (logId) {
  const log = appState.maintenanceLogs.find((item) => String(item.id) === String(logId));
  if (!log) {
    showToast('Data catatan servis tidak ditemukan.');
    return;
  }

  editingMaintenanceId = log.id;

  const fieldMap = [
    ['maint-date', log.date || ''],
    ['maint-unit', log.unit || ''],
    ['maint-type', log.serviceType || ''],
    ['maint-current-km', log.currentKm ?? ''],
    ['maint-next-km', log.nextKm ?? ''],
    ['maint-cost', log.cost ?? ''],
    ['maint-notes', log.notes || '']
  ];

  fieldMap.forEach(([elementId, value]) => {
    const el = document.getElementById(elementId);
    if (el) el.value = value;
  });

  const targetForm = document.getElementById('maintenance-form') || document.getElementById('maint-date');
  if (targetForm) {
    targetForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  showToast('Mode edit aktif: ubah data di form lalu simpan.');
};

window.saveEditedMaintenanceLog = async function (updatedData) {
  if (!editingMaintenanceId) return false;

  const currentLog = appState.maintenanceLogs.find(
    (item) => String(item.id) === String(editingMaintenanceId)
  );

  const mergedItem = {
    ...(currentLog || {}),
    ...updatedData,
    id: editingMaintenanceId
  };

  const payload = mapMaintToDB(mergedItem);
  delete payload.id;

  const { error } = await supabaseClient
    .from('maintenance_logs')
    .update(payload)
    .eq('id', editingMaintenanceId);

  if (error) {
    showToast('Gagal memperbarui catatan servis.');
    return false;
  }

  const updatedRow = {
    ...mergedItem,
    id: editingMaintenanceId,
    unit: payload.fleet_unit,
    date: payload.service_date,
    serviceType: payload.service_type,
    currentKm: payload.odometer,
    nextKm: payload.next_service_odometer,
    cost: payload.cost,
    notes: payload.description
  };

  appState.maintenanceLogs = appState.maintenanceLogs.map((item) =>
    String(item.id) === String(editingMaintenanceId) ? updatedRow : item
  );

  editingMaintenanceId = null;
  refreshAllViews();
  showToast('Catatan servis berhasil diperbarui.');
  return true;
};

window.deleteMaintenanceLog = async function (logId) {
  if (!window.confirm('Hapus catatan servis ini dari database?')) return;
  const { error } = await supabaseClient.from('maintenance_logs').delete().eq('id', logId);
  if (error) {
    showToast('Gagal menghapus catatan servis.');
    return;
  }
  if (String(editingMaintenanceId) === String(logId)) {
    editingMaintenanceId = null;
  }
  appState.maintenanceLogs = appState.maintenanceLogs.filter((l) => String(l.id) !== String(logId));
  refreshAllViews();
  showToast('Catatan servis telah dihapus.');
};

function populateComplianceInputs(unitName) {
  const comp = appState.compliance[unitName] || { plate: '', taxDate: '', kirDate: '' };
  const plateEl = document.getElementById('comp-plate');
  const taxEl = document.getElementById('comp-tax-date');
  const kirEl = document.getElementById('comp-kir-date');

  if (plateEl) plateEl.value = comp.plate === '-' ? '' : (comp.plate || '');
  if (taxEl) taxEl.value = comp.taxDate || '';
  if (kirEl) kirEl.value = comp.kirDate || '';
}

function initMaintenanceController() {
  const maintForm = document.getElementById('maintenance-form');
  const compForm = document.getElementById('compliance-form');
  const maintDateEl = document.getElementById('maint-date');
  const currentKmEl = document.getElementById('maint-current-km');
  const nextKmEl = document.getElementById('maint-next-km');
  const compUnitSelect = document.getElementById('comp-unit');

  if (maintDateEl) maintDateEl.value = getTodayISO();

  currentKmEl?.addEventListener('input', () => {
    const cur = Number(currentKmEl.value) || 0;
    if (cur > 0 && nextKmEl) {
      nextKmEl.value = cur + 5000;
    }
  });

  maintForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newLog = {
      id: 'srv-' + Date.now(),
      unit: document.getElementById('maint-unit').value,
      date: document.getElementById('maint-date').value || getTodayISO(),
      serviceType: document.getElementById('maint-type').value.trim(),
      currentKm: Number(document.getElementById('maint-current-km').value) || 0,
      nextKm: Number(document.getElementById('maint-next-km').value) || 0,
      cost: Number(document.getElementById('maint-cost').value) || 0,
      notes: document.getElementById('maint-notes').value.trim()
    };

    if (editingMaintenanceId) {
      const updated = await saveEditedMaintenanceLog(newLog);
      if (updated) {
        maintForm.reset();
        if (maintDateEl) maintDateEl.value = getTodayISO();
      }
      return;
    }

    const { error } = await supabaseClient.from('maintenance_logs').insert([mapMaintToDB(newLog)]);
    if (error) {
      console.error('Error simpan maintenance_logs:', error);
      showToast('Gagal menyimpan catatan servis ke database.');
      return;
    }

    appState.maintenanceLogs.unshift(newLog);
    maintForm.reset();
    if (maintDateEl) maintDateEl.value = getTodayISO();
    refreshAllViews();
    showToast(`Catatan servis untuk ${newLog.unit} tersimpan di database.`);
  });

  if (compUnitSelect) {
    populateComplianceInputs(compUnitSelect.value);
    compUnitSelect.addEventListener('change', () => {
      populateComplianceInputs(compUnitSelect.value);
    });
  }

  compForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const unit = compUnitSelect?.value;
    if (!unit) {
      showToast('Pilih unit armada terlebih dahulu.');
      return;
    }

    const plate = document.getElementById('comp-plate').value.trim().toUpperCase() || '-';
    const taxDate = document.getElementById('comp-tax-date').value || '';
    const kirDate = document.getElementById('comp-kir-date').value || '';

    const payload = {
      id: unit,
      fleet_unit: unit,
      plate_number: plate,
      tax_expiry: taxDate || null,
      stnk_expiry: taxDate || null,
      kir_expiry: kirDate || null,
      kir_date: kirDate || null,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabaseClient
      .from('fleet_compliance')
      .upsert(payload, { onConflict: 'fleet_unit' });

    if (error) {
      console.error('Error simpan fleet_compliance:', error);
      showToast(`Gagal menyimpan jadwal pajak & KIR: ${error.message}`);
      return;
    }

    appState.compliance[unit] = { plate, taxDate, kirDate };
    refreshAllViews();
    showToast(`Pengingat Pajak & KIR untuk ${unit} tersimpan.`);
  });

  document.getElementById('maint-filter-unit')?.addEventListener('change', renderMaintenanceTable);
}

// ============================================================================
// 8. INVOICE CREATOR & CLOUD CRUD
// ============================================================================
function getCurrentInvoiceFormData() {
  const startDateVal = document.getElementById('inv-start-date')?.value || getTodayISO();
  const rawEndDateVal = document.getElementById('inv-end-date')?.value || startDateVal;
  const endDateVal = rawEndDateVal < startDateVal ? startDateVal : rawEndDateVal;
  const computedDuration = buildAutoScheduleText(startDateVal, endDateVal);

  const rentalFee = Number(document.getElementById('inv-rental-fee')?.value) || 0;
  const extraFee = Number(document.getElementById('inv-extra-fee')?.value) || 0;
  const totalAmount = rentalFee + extraFee;
  const dpPercent = Number(document.getElementById('inv-dp-percent')?.value) || 50;
  const dpAmount = Math.round((totalAmount * dpPercent) / 100);

  return {
    id: document.getElementById('inv-edit-id')?.value || '',
    invoiceNumber: document.getElementById('inv-number')?.value.trim() || '-',
    issueDate: document.getElementById('inv-issue-date')?.value || getTodayISO(),
    dueDate: document.getElementById('inv-due-date')?.value || getTodayISO(),
    startDate: startDateVal,
    endDate: endDateVal,
    clientName: document.getElementById('inv-client-name')?.value.trim() || 'Nama Penyewa / Instansi',
    clientPhone: document.getElementById('inv-client-phone')?.value.trim() || '-',
    unit: document.getElementById('inv-unit')?.value || '-',
    duration: computedDuration,
    route: document.getElementById('inv-route')?.value.trim() || '-',
    rentalFee,
    extraFee,
    totalAmount,
    dpPercent,
    dpAmount,
    status: document.getElementById('inv-status')?.value || 'unpaid',
    notes: document.getElementById('inv-notes')?.value.trim() || ''
  };
}

function syncInvoiceLivePreview() {
  const data = getCurrentInvoiceFormData();
  const remaining = Math.max(0, data.totalAmount - data.dpAmount);
  const st = getInvoiceStatusMeta(data.status);

  const scheduleBadge = document.getElementById('inv-auto-duration-badge');
  if (scheduleBadge) scheduleBadge.textContent = data.duration;

  document.getElementById('inv-prev-no').textContent = data.invoiceNumber;
  document.getElementById('inv-prev-issue-date').textContent = `Terbit: ${formatDateID(data.issueDate)}`;
  document.getElementById('inv-prev-due-date').textContent = `Jatuh Tempo: ${formatDateID(data.dueDate)}`;
  document.getElementById('inv-prev-client-name').textContent = data.clientName;
  document.getElementById('inv-prev-client-phone').textContent = data.clientPhone;
  document.getElementById('inv-prev-unit').textContent = data.unit;
  document.getElementById('inv-prev-route').textContent = data.route;
  document.getElementById('inv-prev-duration').textContent = data.duration;

  const notesEl = document.getElementById('inv-prev-notes');
  if (notesEl) notesEl.textContent = data.notes ? `Catatan: ${data.notes}` : '';

  document.getElementById('inv-prev-rental-fee').textContent = formatRupiah(data.rentalFee);

  const extraRow = document.getElementById('inv-prev-extra-row');
  if (extraRow) {
    extraRow.style.display = data.extraFee > 0 ? 'table-row' : 'none';
    document.getElementById('inv-prev-extra-fee').textContent = formatRupiah(data.extraFee);
  }

  document.getElementById('inv-prev-total-amount').textContent = formatRupiah(data.totalAmount);
  document.getElementById('inv-prev-dp-percent').textContent = data.dpPercent;
  document.getElementById('inv-prev-dp-amount').textContent = formatRupiah(data.dpAmount);
  document.getElementById('inv-prev-remaining-amount').textContent = formatRupiah(remaining);

  const stampEl = document.getElementById('inv-prev-stamp');
  if (stampEl) {
    stampEl.className = `receipt-stamp ${st.className}`;
    stampEl.textContent = st.stamp;
  }

  document.getElementById('inv-prev-company-contact').textContent = appState.settings.companyContact;
  document.getElementById('inv-prev-bank-info').textContent = appState.settings.bankInfo;
  document.getElementById('inv-prev-city-date').textContent = `${appState.settings.city}, ${formatDateID(data.issueDate)}`;
  document.getElementById('inv-prev-signer-name').textContent = appState.settings.signerName;

  const fileHintEl = document.getElementById('inv-preview-filename-hint');
  if (fileHintEl) {
    fileHintEl.textContent = buildOfficialPdfFileName('invoice', data.invoiceNumber, data.clientName);
  }
}

function setInvoiceEditModeUI(isEditing, invCode = '') {
  const banner = document.getElementById('inv-edit-banner');
  const titleEl = document.getElementById('inv-form-title');
  const submitLabel = document.getElementById('btn-inv-submit-label');
  const resetLabel = document.getElementById('btn-inv-reset-label');

  if (isEditing) {
    if (banner) banner.style.display = 'flex';
    document.getElementById('inv-edit-code').textContent = invCode;
    if (titleEl) titleEl.textContent = 'Edit Invoice Tersimpan';
    if (submitLabel) submitLabel.textContent = 'Simpan Perubahan';
    if (resetLabel) resetLabel.textContent = 'Batal';
  } else {
    if (banner) banner.style.display = 'none';
    if (titleEl) titleEl.textContent = 'Formulir Penerbitan Invoice (Tagihan)';
    if (submitLabel) submitLabel.textContent = 'Simpan Invoice';
    if (resetLabel) resetLabel.textContent = 'Reset';
  }
}

function resetInvoiceForm() {
  const form = document.getElementById('invoice-form');
  if (form) form.reset();

  const today = getTodayISO();
  document.getElementById('inv-edit-id').value = '';
  document.getElementById('inv-number').value = generateNextInvoiceNumber();
  document.getElementById('inv-issue-date').value = today;
  document.getElementById('inv-due-date').value = today;

  const startEl = document.getElementById('inv-start-date');
  const endEl = document.getElementById('inv-end-date');
  if (startEl) startEl.value = today;
  if (endEl) {
    endEl.value = today;
    endEl.min = today;
  }

  document.getElementById('inv-extra-fee').value = 0;
  document.getElementById('inv-dp-percent').value = '50';
  document.getElementById('inv-status').value = 'unpaid';
  setInvoiceEditModeUI(false);
  syncInvoiceLivePreview();
  evaluateInvoiceUnitConflict();
}

window.editInvoice = function (invoiceId) {
  const item = appState.invoices.find((i) => i.id === invoiceId);
  if (!item) return;

  navigateToRoute('create-invoice');

  const sDate = item.startDate || item.issueDate || getTodayISO();
  const eDate = item.endDate || sDate;

  document.getElementById('inv-edit-id').value = item.id;
  document.getElementById('inv-number').value = item.invoiceNumber;
  document.getElementById('inv-issue-date').value = item.issueDate;
  document.getElementById('inv-due-date').value = item.dueDate;

  const startEl = document.getElementById('inv-start-date');
  const endEl = document.getElementById('inv-end-date');
  if (startEl) startEl.value = sDate;
  if (endEl) {
    endEl.min = sDate;
    endEl.value = eDate;
  }

  document.getElementById('inv-client-name').value = item.clientName;
  document.getElementById('inv-client-phone').value = item.clientPhone;
  document.getElementById('inv-unit').value = item.unit;
  document.getElementById('inv-route').value = item.route;
  document.getElementById('inv-rental-fee').value = item.rentalFee;
  document.getElementById('inv-extra-fee').value = item.extraFee || 0;
  document.getElementById('inv-dp-percent').value = String(item.dpPercent || 50);
  document.getElementById('inv-status').value = item.status;
  document.getElementById('inv-notes').value = item.notes || '';

  setInvoiceEditModeUI(true, item.invoiceNumber);
  syncInvoiceLivePreview();
  evaluateInvoiceUnitConflict();
};

window.convertInvoiceToReceipt = function (invoiceId) {
  const inv = appState.invoices.find((i) => i.id === invoiceId);
  if (!inv) return;

  navigateToRoute('create-receipt');
  resetCreatorForm();

  const today = getTodayISO();
  const sDate = inv.startDate || today;
  const eDate = inv.endDate || sDate;

  document.getElementById('inp-client-name').value = inv.clientName;
  document.getElementById('inp-client-phone').value = inv.clientPhone;
  document.getElementById('inp-unit').value = inv.unit;
  document.getElementById('inp-route').value = inv.route;

  const startEl = document.getElementById('inp-start-date');
  const endEl = document.getElementById('inp-end-date');
  if (startEl) startEl.value = sDate;
  if (endEl) {
    endEl.min = sDate;
    endEl.value = eDate;
  }

  document.getElementById('inp-total-amount').value = inv.totalAmount;
  document.getElementById('inp-paid-amount').value = inv.dpAmount || inv.totalAmount;
  document.getElementById('inp-notes').value = `Ref Invoice: ${inv.invoiceNumber}. ${inv.notes || ''}`.trim();

  autoDetectPaymentStatus();
  syncLivePreview();
  showToast(`Data dari ${inv.invoiceNumber} disalin ke Kwitansi. Periksa nominal lalu klik Simpan.`);
};

window.deleteInvoice = async function (invoiceId) {
  const target = appState.invoices.find((i) => i.id === invoiceId);
  if (!target) return;

  if (!window.confirm(`Hapus invoice ${target.invoiceNumber} atas nama ${target.clientName} dari database?`)) return;

  const { error } = await supabaseClient.from('invoices').delete().eq('id', invoiceId);
  if (error) {
    showToast('Gagal menghapus invoice dari database.');
    return;
  }

  appState.invoices = appState.invoices.filter((i) => i.id !== invoiceId);
  refreshAllViews();
  showToast(`Invoice ${target.invoiceNumber} telah dihapus.`);
};

function initInvoiceForm() {
  const form = document.getElementById('invoice-form');
  if (!form) return;

  resetInvoiceForm();

  form.querySelectorAll('input[type="date"]').forEach((dateEl) => {
    dateEl.addEventListener('click', () => {
      if (typeof dateEl.showPicker === 'function') {
        try { dateEl.showPicker(); } catch (_) {}
      }
    });
  });

  const startDateInput = document.getElementById('inv-start-date');
  const endDateInput = document.getElementById('inv-end-date');

  startDateInput?.addEventListener('change', () => {
    if (!startDateInput.value) return;
    if (endDateInput) {
      endDateInput.min = startDateInput.value;
      if (!endDateInput.value || endDateInput.value < startDateInput.value) {
        endDateInput.value = startDateInput.value;
      }
    }
    syncInvoiceLivePreview();
    evaluateInvoiceUnitConflict();
  });

  endDateInput?.addEventListener('change', () => {
    if (startDateInput?.value && endDateInput.value && endDateInput.value < startDateInput.value) {
      endDateInput.value = startDateInput.value;
    }
    syncInvoiceLivePreview();
    evaluateInvoiceUnitConflict();
  });

  form.querySelectorAll('input, select').forEach((el) => {
    el.addEventListener('input', () => {
      syncInvoiceLivePreview();
      evaluateInvoiceUnitConflict();
    });
    el.addEventListener('change', () => {
      syncInvoiceLivePreview();
      evaluateInvoiceUnitConflict();
    });
  });

  document.getElementById('btn-inv-reset')?.addEventListener('click', () => {
    resetInvoiceForm();
    showToast('Formulir siap untuk invoice baru.');
  });

  document.getElementById('btn-inv-cancel-edit')?.addEventListener('click', () => {
    resetInvoiceForm();
    showToast('Mode edit invoice dibatalkan.');
  });

  document.getElementById('btn-inv-download-pdf')?.addEventListener('click', () => {
    downloadDocumentAsPDF('invoice', getCurrentInvoiceFormData());
  });

  document.getElementById('btn-inv-whatsapp')?.addEventListener('click', () => {
    sendDocumentPdfToWhatsApp('invoice', getCurrentInvoiceFormData());
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = getCurrentInvoiceFormData();

    if (formData.id) {
      const { error } = await supabaseClient
        .from('invoices')
        .update(mapInvoiceToDB(formData))
        .eq('id', formData.id);

      if (error) {
        showToast('Gagal menyimpan perubahan invoice ke database.');
        return;
      }

      const idx = appState.invoices.findIndex((i) => i.id === formData.id);
      if (idx !== -1) appState.invoices[idx] = { ...formData };
      refreshAllViews();
      resetInvoiceForm();
      showToast(`Perubahan pada ${formData.invoiceNumber} tersimpan di database.`);
    } else {
      const newInvoice = { ...formData, id: 'inv-' + Date.now() };
      const { error } = await supabaseClient.from('invoices').insert([mapInvoiceToDB(newInvoice)]);

      if (error) {
        showToast('Gagal menyimpan invoice baru ke database.');
        return;
      }

      appState.invoices.unshift(newInvoice);
      refreshAllViews();
      resetInvoiceForm();
      showToast(`Invoice ${newInvoice.invoiceNumber} berhasil disimpan ke database.`);
    }
  });
}

// ============================================================================
// 9. RECEIPT CREATOR & CLOUD CRUD
// ============================================================================
function autoDetectPaymentStatus() {
  const totalVal = Number(document.getElementById('inp-total-amount')?.value) || 0;
  const paidRaw = document.getElementById('inp-paid-amount')?.value;
  const paidVal = Number(paidRaw) || 0;
  const statusEl = document.getElementById('inp-status');
  if (!statusEl) return;

  if (paidRaw === '' || paidVal <= 0) {
    statusEl.value = 'pending';
  } else if (totalVal > 0 && paidVal < totalVal) {
    statusEl.value = 'dp';
  } else {
    statusEl.value = 'paid';
  }
}

function getCurrentFormData() {
  const startDateVal = document.getElementById('inp-start-date')?.value || getTodayISO();
  const rawEndDateVal = document.getElementById('inp-end-date')?.value || startDateVal;
  const endDateVal = rawEndDateVal < startDateVal ? startDateVal : rawEndDateVal;
  const computedDuration = buildAutoScheduleText(startDateVal, endDateVal);

  return {
    id: document.getElementById('inp-edit-id')?.value || '',
    receiptNumber: document.getElementById('inp-receipt-no')?.value.trim() || '-',
    date: document.getElementById('inp-date')?.value || getTodayISO(),
    startDate: startDateVal,
    endDate: endDateVal,
    clientName: document.getElementById('inp-client-name')?.value.trim() || 'Nama Penyewa / Instansi',
    clientPhone: document.getElementById('inp-client-phone')?.value.trim() || '-',
    unit: document.getElementById('inp-unit')?.value || '-',
    duration: computedDuration,
    route: document.getElementById('inp-route')?.value.trim() || '-',
    totalAmount: Number(document.getElementById('inp-total-amount')?.value) || 0,
    paidAmount: Number(document.getElementById('inp-paid-amount')?.value) || 0,
    status: document.getElementById('inp-status')?.value || 'paid',
    paymentMethod: document.getElementById('inp-payment-method')?.value || 'Transfer Bank',
    notes: document.getElementById('inp-notes')?.value.trim() || ''
  };
}

function syncLivePreview() {
  const data = getCurrentFormData();
  const remaining = Math.max(0, data.totalAmount - data.paidAmount);
  const st = getReceiptStatusMeta(data.status);
  const formattedDate = formatDateID(data.date);

  const scheduleBadge = document.getElementById('auto-duration-badge');
  if (scheduleBadge) scheduleBadge.textContent = data.duration;

  document.getElementById('prev-receipt-no').textContent = data.receiptNumber;
  document.getElementById('prev-date').textContent = formattedDate;
  document.getElementById('prev-client-name').textContent = data.clientName;
  document.getElementById('prev-client-phone').textContent = data.clientPhone;
  document.getElementById('prev-terbilang').textContent = terbilang(data.paidAmount);
  document.getElementById('prev-unit').textContent = data.unit;
  document.getElementById('prev-route').textContent = data.route;
  document.getElementById('prev-duration').textContent = data.duration;
  document.getElementById('prev-method').textContent = data.paymentMethod;

  const notesEl = document.getElementById('prev-notes');
  if (notesEl) notesEl.textContent = data.notes ? `Catatan: ${data.notes}` : '';

  document.getElementById('prev-paid-amount').textContent = formatRupiah(data.paidAmount);
  document.getElementById('prev-total-amount').textContent = formatRupiah(data.totalAmount);
  document.getElementById('prev-remaining-amount').textContent = formatRupiah(remaining);

  const stampEl = document.getElementById('prev-stamp');
  if (stampEl) {
    stampEl.className = `receipt-stamp ${st.className}`;
    stampEl.textContent = st.stamp;
  }

  document.getElementById('prev-company-contact').textContent = appState.settings.companyContact;
  document.getElementById('prev-bank-info').textContent = appState.settings.bankInfo;
  document.getElementById('prev-city-date').textContent = `${appState.settings.city}, ${formattedDate}`;
  document.getElementById('prev-signer-name').textContent = appState.settings.signerName;

  const fileHintEl = document.getElementById('preview-filename-hint');
  if (fileHintEl) {
    fileHintEl.textContent = buildOfficialPdfFileName('receipt', data.receiptNumber, data.clientName);
  }
}

function setEditModeUI(isEditing, receiptCode = '') {
  const banner = document.getElementById('edit-mode-banner');
  const titleEl = document.getElementById('creator-form-title');
  const submitLabel = document.getElementById('btn-submit-label');
  const resetLabel = document.getElementById('btn-reset-label');

  if (isEditing) {
    if (banner) banner.style.display = 'flex';
    document.getElementById('edit-mode-code').textContent = receiptCode;
    if (titleEl) titleEl.textContent = 'Edit Kwitansi Tersimpan';
    if (submitLabel) submitLabel.textContent = 'Simpan Perubahan';
    if (resetLabel) resetLabel.textContent = 'Batal';
  } else {
    if (banner) banner.style.display = 'none';
    if (titleEl) titleEl.textContent = 'Formulir Penerbitan Kwitansi';
    if (submitLabel) submitLabel.textContent = 'Simpan Kwitansi';
    if (resetLabel) resetLabel.textContent = 'Reset';
  }
}

function resetCreatorForm() {
  const form = document.getElementById('receipt-form');
  if (form) form.reset();

  const today = getTodayISO();
  document.getElementById('inp-edit-id').value = '';
  document.getElementById('inp-receipt-no').value = generateNextReceiptNumber();
  document.getElementById('inp-date').value = today;

  const startEl = document.getElementById('inp-start-date');
  const endEl = document.getElementById('inp-end-date');
  if (startEl) startEl.value = today;
  if (endEl) {
    endEl.value = today;
    endEl.min = today;
  }

  document.getElementById('inp-status').value = 'pending';
  setEditModeUI(false);
  syncLivePreview();
}

window.editReceipt = function (receiptId) {
  const item = appState.receipts.find((r) => r.id === receiptId);
  if (!item) return;

  navigateToRoute('create-receipt');

  const fallbackDate = item.date || getTodayISO();
  const sDate = item.startDate || fallbackDate;
  const eDate = item.endDate || sDate;

  document.getElementById('inp-edit-id').value = item.id;
  document.getElementById('inp-receipt-no').value = item.receiptNumber;
  document.getElementById('inp-date').value = fallbackDate;

  const startEl = document.getElementById('inp-start-date');
  const endEl = document.getElementById('inp-end-date');
  if (startEl) startEl.value = sDate;
  if (endEl) {
    endEl.min = sDate;
    endEl.value = eDate;
  }

  document.getElementById('inp-client-name').value = item.clientName;
  document.getElementById('inp-client-phone').value = item.clientPhone;
  document.getElementById('inp-unit').value = item.unit;
  document.getElementById('inp-route').value = item.route;
  document.getElementById('inp-total-amount').value = item.totalAmount;
  document.getElementById('inp-paid-amount').value = item.paidAmount;
  document.getElementById('inp-status').value = item.status;
  document.getElementById('inp-payment-method').value = item.paymentMethod || 'Transfer Bank';
  document.getElementById('inp-notes').value = item.notes || '';

  setEditModeUI(true, item.receiptNumber);
  syncLivePreview();
};

function initCreatorForm() {
  const form = document.getElementById('receipt-form');
  if (!form) return;

  resetCreatorForm();

  form.querySelectorAll('input[type="date"]').forEach((dateEl) => {
    dateEl.addEventListener('click', () => {
      if (typeof dateEl.showPicker === 'function') {
        try { dateEl.showPicker(); } catch (_) {}
      }
    });
  });

  const startDateInput = document.getElementById('inp-start-date');
  const endDateInput = document.getElementById('inp-end-date');

  startDateInput?.addEventListener('change', () => {
    if (!startDateInput.value) return;
    if (endDateInput) {
      endDateInput.min = startDateInput.value;
      if (!endDateInput.value || endDateInput.value < startDateInput.value) {
        endDateInput.value = startDateInput.value;
      }
    }
    syncLivePreview();
  });

  endDateInput?.addEventListener('change', () => {
    if (startDateInput?.value && endDateInput.value && endDateInput.value < startDateInput.value) {
      endDateInput.value = startDateInput.value;
    }
    syncLivePreview();
  });

  const totalInput = document.getElementById('inp-total-amount');
  const paidInput = document.getElementById('inp-paid-amount');
  const statusSelect = document.getElementById('inp-status');

  totalInput?.addEventListener('input', () => {
    autoDetectPaymentStatus();
    syncLivePreview();
  });

  paidInput?.addEventListener('input', () => {
    autoDetectPaymentStatus();
    syncLivePreview();
  });

  statusSelect?.addEventListener('change', () => {
    if (statusSelect.value === 'paid') {
      const totalVal = Number(totalInput?.value) || 0;
      if (totalVal > 0 && paidInput) {
        paidInput.value = totalVal;
      }
    }
    syncLivePreview();
  });

  const otherInputs = form.querySelectorAll('#inp-receipt-no, #inp-date, #inp-client-name, #inp-client-phone, #inp-unit, #inp-route, #inp-payment-method, #inp-notes');
  otherInputs.forEach((el) => {
    el.addEventListener('input', syncLivePreview);
    el.addEventListener('change', syncLivePreview);
  });

  document.getElementById('btn-reset-form')?.addEventListener('click', () => {
    resetCreatorForm();
    showToast('Formulir siap untuk kwitansi baru.');
  });

  document.getElementById('btn-cancel-edit')?.addEventListener('click', () => {
    resetCreatorForm();
    showToast('Mode edit dibatalkan.');
  });

  document.getElementById('btn-download-pdf-direct')?.addEventListener('click', () => {
    downloadDocumentAsPDF('receipt', getCurrentFormData());
  });

  document.getElementById('btn-whatsapp-direct')?.addEventListener('click', () => {
    sendDocumentPdfToWhatsApp('receipt', getCurrentFormData());
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = getCurrentFormData();

    if (formData.id) {
      const { error } = await supabaseClient
        .from('receipts')
        .update(mapReceiptToDB(formData))
        .eq('id', formData.id);

      if (error) {
        showToast('Gagal menyimpan perubahan kwitansi ke database.');
        return;
      }

      const idx = appState.receipts.findIndex((r) => r.id === formData.id);
      if (idx !== -1) appState.receipts[idx] = { ...formData };
      refreshAllViews();
      resetCreatorForm();
      showToast(`Perubahan pada ${formData.receiptNumber} tersimpan di database.`);
    } else {
      const newReceipt = { ...formData, id: 'kwt-' + Date.now() };
      const { error } = await supabaseClient.from('receipts').insert([mapReceiptToDB(newReceipt)]);

      if (error) {
        showToast('Gagal menyimpan kwitansi baru ke database.');
        return;
      }

      appState.receipts.unshift(newReceipt);
      refreshAllViews();
      resetCreatorForm();
      showToast(`Kwitansi ${newReceipt.receiptNumber} berhasil disimpan ke database.`);
    }
  });
}

// ============================================================================
// 10. HTML BUILDERS (INVOICE & KWITANSI) + MODAL & PRINT ENGINE
// ============================================================================
function buildInvoiceHTML(item) {
  const remaining = Math.max(0, (Number(item.totalAmount) || 0) - (Number(item.dpAmount) || 0));
  const st = getInvoiceStatusMeta(item.status);

  return `
    <div class="receipt-paper">
      <div class="receipt-top-bar"></div>
      <div class="receipt-header">
        <div class="receipt-brand">
          <img src="./assets/logo.PNG" alt="Vikensa Trans" class="receipt-logo" crossorigin="anonymous" onerror="this.style.display='none';" />
          <div>
            <h2 class="receipt-company">VIKENSA TRANS</h2>
            <p class="receipt-tagline">Your Journey, Our Priority</p>
            <p class="receipt-address">${escapeHTMLText(appState.settings.companyContact)}</p>
          </div>
        </div>
        <div class="receipt-title-box">
          <span class="receipt-doc-type invoice-badge">INVOICE TAGIHAN</span>
          <span class="receipt-doc-no">${escapeHTMLText(item.invoiceNumber)}</span>
          <span class="receipt-doc-date">Terbit: ${escapeHTMLText(formatDateID(item.issueDate))}</span>
          <span class="receipt-due-text">Jatuh Tempo: ${escapeHTMLText(formatDateID(item.dueDate))}</span>
        </div>
      </div>

      <div class="receipt-divider"></div>

      <div class="receipt-body">
        <div class="receipt-row">
          <span class="receipt-field-label">Ditagihkan Kepada</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">
            <strong>${escapeHTMLText(item.clientName)}</strong>
            <span class="receipt-sub-val">${escapeHTMLText(item.clientPhone)}</span>
          </div>
        </div>

        <table class="invoice-items-table">
          <thead>
            <tr>
              <th>Deskripsi Layanan Sewa Armada</th>
              <th class="text-right">Jumlah (IDR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>${escapeHTMLText(item.unit)}</strong>
                <div class="invoice-item-sub">
                  <span>Rute: <strong>${escapeHTMLText(item.route)}</strong></span> •
                  <span>Jadwal: <strong>${escapeHTMLText(item.duration || '-')}</strong></span>
                </div>
                ${item.notes ? `<div class="invoice-item-note">Catatan: ${escapeHTMLText(item.notes)}</div>` : ''}
              </td>
              <td class="text-right">${formatRupiah(item.rentalFee)}</td>
            </tr>
            ${
              Number(item.extraFee) > 0
                ? `<tr>
                    <td>Biaya Tambahan / Operasional / Tol / Parkir</td>
                    <td class="text-right">${formatRupiah(item.extraFee)}</td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <div class="receipt-summary-grid">
        <div class="receipt-payment-box">
          <div class="nominal-tag">
            <span>TOTAL TAGIHAN SEWA</span>
            <strong>${formatRupiah(item.totalAmount)}</strong>
          </div>
          <div class="nominal-breakdown">
            <div>
              <span>Minimal DP (${item.dpPercent || 50}%):</span>
              <strong>${formatRupiah(item.dpAmount)}</strong>
            </div>
            <div>
              <span>Sisa Pelunasan:</span>
              <strong>${formatRupiah(remaining)}</strong>
            </div>
          </div>
          <div class="invoice-bank-box">
            <strong>Instruksi Pembayaran Transfer:</strong>
            <span>${escapeHTMLText(appState.settings.bankInfo)}</span>
          </div>
        </div>

        <div class="receipt-sign-area">
          <div class="receipt-stamp ${st.className}">${escapeHTMLText(st.stamp)}</div>
          <p class="sign-date">${escapeHTMLText(appState.settings.city)}, ${escapeHTMLText(formatDateID(item.issueDate))}</p>
          <p class="sign-role">Hormat Kami,</p>
          <div class="sign-space"></div>
          <p class="sign-name">${escapeHTMLText(appState.settings.signerName)}</p>
          <p class="sign-company">Vikensa Trans Management</p>
        </div>
      </div>

      <div class="receipt-footer-bar">
        <span>Harap melakukan konfirmasi bukti transfer kepada Admin Vikensa Trans untuk penerbitan Kwitansi Resmi.</span>
      </div>
    </div>
  `;
}

function buildReceiptHTML(item) {
  const remaining = Math.max(0, (Number(item.totalAmount) || 0) - (Number(item.paidAmount) || 0));
  const st = getReceiptStatusMeta(item.status);
  const formattedDate = formatDateID(item.date);

  return `
    <div class="receipt-paper">
      <div class="receipt-top-bar"></div>
      <div class="receipt-header">
        <div class="receipt-brand">
          <img src="./assets/logo.PNG" alt="Vikensa Trans" class="receipt-logo" crossorigin="anonymous" onerror="this.style.display='none';" />
          <div>
            <h2 class="receipt-company">VIKENSA TRANS</h2>
            <p class="receipt-tagline">Your Journey, Our Priority</p>
            <p class="receipt-address">${escapeHTMLText(appState.settings.companyContact)}</p>
          </div>
        </div>
        <div class="receipt-title-box">
          <span class="receipt-doc-type">KWITANSI PEMBAYARAN</span>
          <span class="receipt-doc-no">${escapeHTMLText(item.receiptNumber)}</span>
          <span class="receipt-doc-date">${escapeHTMLText(formattedDate)}</span>
        </div>
      </div>

      <div class="receipt-divider"></div>

      <div class="receipt-body">
        <div class="receipt-row">
          <span class="receipt-field-label">Telah Terima Dari</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">
            <strong>${escapeHTMLText(item.clientName)}</strong>
            <span class="receipt-sub-val">${escapeHTMLText(item.clientPhone)}</span>
          </div>
        </div>

        <div class="receipt-row">
          <span class="receipt-field-label">Uang Sejumlah</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-terbilang-box">
            <em>${escapeHTMLText(terbilang(item.paidAmount))}</em>
          </div>
        </div>

        <div class="receipt-row">
          <span class="receipt-field-label">Untuk Pembayaran</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">
            <strong>${escapeHTMLText(item.unit)}</strong>
            <div class="receipt-detail-list">
              <span><strong>Rute:</strong> ${escapeHTMLText(item.route)}</span>
              <span><strong>Jadwal:</strong> ${escapeHTMLText(item.duration || '-')}</span>
              <span><strong>Metode:</strong> ${escapeHTMLText(item.paymentMethod || 'Transfer Bank')}</span>
            </div>
            ${item.notes ? `<p class="receipt-notes-text">Catatan: ${escapeHTMLText(item.notes)}</p>` : ''}
          </div>
        </div>
      </div>

      <div class="receipt-summary-grid">
        <div class="receipt-payment-box">
          <div class="nominal-tag">
            <span>NOMINAL DITERIMA</span>
            <strong>${formatRupiah(item.paidAmount)}</strong>
          </div>
          <div class="nominal-breakdown">
            <div>
              <span>Total Tagihan:</span>
              <strong>${formatRupiah(item.totalAmount)}</strong>
            </div>
            <div>
              <span>Sisa Tagihan:</span>
              <strong>${formatRupiah(remaining)}</strong>
            </div>
          </div>
          <div class="receipt-bank-note">${escapeHTMLText(appState.settings.bankInfo)}</div>
        </div>

        <div class="receipt-sign-area">
          <div class="receipt-stamp ${st.className}">${escapeHTMLText(st.stamp)}</div>
          <p class="sign-date">${escapeHTMLText(appState.settings.city)}, ${escapeHTMLText(formattedDate)}</p>
          <p class="sign-role">Hormat Kami,</p>
          <div class="sign-space"></div>
          <p class="sign-name">${escapeHTMLText(appState.settings.signerName)}</p>
          <p class="sign-company">Vikensa Trans Management</p>
        </div>
      </div>

      <div class="receipt-footer-bar">
        <span>Dokumen ini sah dan diterbitkan secara digital oleh Sistem Administrasi Vikensa Trans.</span>
      </div>
    </div>
  `;
}

function printReceiptElement(sourceElement) {
  const printMount = document.getElementById('print-mount');
  if (!printMount || !sourceElement) return;

  printMount.innerHTML = '';
  printMount.appendChild(sourceElement.cloneNode(true));
  window.print();
}

window.openDocumentModal = function (docType, docId) {
  const item = docType === 'invoice'
    ? appState.invoices.find((i) => i.id === docId)
    : appState.receipts.find((r) => r.id === docId);
  if (!item) return;

  appState.activeModalDoc = { type: docType, id: docId };
  const modal = document.getElementById('receipt-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-receipt-body');
  const modalSub = document.getElementById('modal-receipt-subtitle');

  const docNum = docType === 'invoice' ? item.invoiceNumber : item.receiptNumber;
  if (modalTitle) modalTitle.textContent = docType === 'invoice' ? 'Detail & Cetak Invoice' : 'Detail & Cetak Kwitansi';
  if (modalSub) modalSub.textContent = buildOfficialPdfFileName(docType, docNum, item.clientName);
  if (modalBody) modalBody.innerHTML = docType === 'invoice' ? buildInvoiceHTML(item) : buildReceiptHTML(item);
  if (modal) modal.classList.add('active');
};

window.downloadDocById = function (docType, docId) {
  const item = docType === 'invoice'
    ? appState.invoices.find((i) => i.id === docId)
    : appState.receipts.find((r) => r.id === docId);
  if (!item) return;
  downloadDocumentAsPDF(docType, item);
};

window.shareDocPdfById = function (docType, docId) {
  const item = docType === 'invoice'
    ? appState.invoices.find((i) => i.id === docId)
    : appState.receipts.find((r) => r.id === docId);
  if (!item) return;
  sendDocumentPdfToWhatsApp(docType, item);
};

window.markReceiptAsPaid = async function (receiptId) {
  const idx = appState.receipts.findIndex((r) => r.id === receiptId);
  if (idx === -1) return;

  const total = appState.receipts[idx].totalAmount;
  const { error } = await supabaseClient
    .from('receipts')
    .update({ status: 'paid', paid_amount: total })
    .eq('id', receiptId);

  if (error) {
    showToast('Gagal memperbarui status kwitansi di database.');
    return;
  }

  appState.receipts[idx].status = 'paid';
  appState.receipts[idx].paidAmount = total;
  refreshAllViews();
  showToast(`Status ${appState.receipts[idx].receiptNumber} diperbarui menjadi LUNAS.`);
};

window.deleteReceipt = async function (receiptId) {
  const target = appState.receipts.find((r) => r.id === receiptId);
  if (!target) return;

  if (!window.confirm(`Hapus kwitansi ${target.receiptNumber} atas nama ${target.clientName} dari database?`)) return;

  const { error } = await supabaseClient.from('receipts').delete().eq('id', receiptId);
  if (error) {
    showToast('Gagal menghapus kwitansi dari database.');
    return;
  }

  appState.receipts = appState.receipts.filter((r) => r.id !== receiptId);
  refreshAllViews();
  showToast(`Kwitansi ${target.receiptNumber} telah dihapus.`);
};

function initModalAndHistoryControls() {
  const modal = document.getElementById('receipt-modal');
  const closeBtn = document.getElementById('btn-modal-close');
  const printBtn = document.getElementById('btn-modal-print');
  const downloadPdfBtn = document.getElementById('btn-modal-download-pdf');
  const waBtn = document.getElementById('btn-modal-whatsapp');

  closeBtn?.addEventListener('click', () => modal?.classList.remove('active'));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('active');
  });

  printBtn?.addEventListener('click', () => {
    const receiptNode = document.querySelector('#modal-receipt-body .receipt-paper');
    printReceiptElement(receiptNode);
  });

  downloadPdfBtn?.addEventListener('click', () => {
    if (!appState.activeModalDoc) return;
    if (appState.activeModalDoc.type === 'dispatch') {
      copyDispatchText(appState.activeModalDoc.id, appState.activeModalDoc.orderId || '');
      return;
    }
    window.downloadDocById(appState.activeModalDoc.type, appState.activeModalDoc.id);
  });

  waBtn?.addEventListener('click', () => {
    if (!appState.activeModalDoc) return;
    if (appState.activeModalDoc.type === 'dispatch') {
      sendDispatchWhatsApp(appState.activeModalDoc.id, appState.activeModalDoc.orderId || '');
      return;
    }
    window.shareDocPdfById(appState.activeModalDoc.type, appState.activeModalDoc.id);
  });

  document.getElementById('history-search-input')?.addEventListener('input', renderHistoryTable);
  document.getElementById('history-status-filter')?.addEventListener('change', renderHistoryTable);
  document.getElementById('inv-search-input')?.addEventListener('input', renderInvoiceTable);
  document.getElementById('inv-status-filter')?.addEventListener('change', renderInvoiceTable);

  document.getElementById('btn-dash-export-csv')?.addEventListener('click', exportReceiptsToCSV);
  document.getElementById('btn-history-export-csv')?.addEventListener('click', exportReceiptsToCSV);
  document.getElementById('btn-inv-export-csv')?.addEventListener('click', exportInvoicesToCSV);
}

// ============================================================================
// 11. SETTINGS & BACKUP CONTROLLER (CLOUD SYNC)
// ============================================================================
function populateSettingsForm() {
  document.getElementById('set-prefix').value = appState.settings.prefix;
  document.getElementById('set-inv-prefix').value = appState.settings.invoicePrefix || 'VKS/INV';
  document.getElementById('set-city').value = appState.settings.city;
  document.getElementById('set-signer').value = appState.settings.signerName;
  document.getElementById('set-contact').value = appState.settings.companyContact;
  document.getElementById('set-bank').value = appState.settings.bankInfo;
}

function initSettingsForm() {
  populateSettingsForm();

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const updatedSettings = {
      prefix: document.getElementById('set-prefix').value.trim() || 'VKS/KWT',
      invoicePrefix: document.getElementById('set-inv-prefix').value.trim() || 'VKS/INV',
      city: document.getElementById('set-city').value.trim() || 'Cianjur',
      signerName: document.getElementById('set-signer').value.trim() || 'Admin Operasional',
      companyContact: document.getElementById('set-contact').value.trim(),
      bankInfo: document.getElementById('set-bank').value.trim()
    };

    const { error } = await supabaseClient.from('app_settings').upsert({
      id: 1,
      prefix: updatedSettings.prefix,
      invoice_prefix: updatedSettings.invoicePrefix,
      city: updatedSettings.city,
      signer_name: updatedSettings.signerName,
      company_contact: updatedSettings.companyContact,
      bank_info: updatedSettings.bankInfo
    });

    if (error) {
      showToast('Gagal menyimpan pengaturan ke database.');
      return;
    }

    appState.settings = updatedSettings;
    refreshAllViews();
    if (!document.getElementById('inp-edit-id').value) {
      document.getElementById('inp-receipt-no').value = generateNextReceiptNumber();
    }
    if (!document.getElementById('inv-edit-id').value) {
      document.getElementById('inv-number').value = generateNextInvoiceNumber();
    }
    syncLivePreview();
    syncInvoiceLivePreview();
    showToast('Pengaturan berhasil disimpan ke database cloud.');
  });

  document.getElementById('btn-backup-json')?.addEventListener('click', backupDataToJSON);
  document.getElementById('inp-restore-json')?.addEventListener('change', handleRestoreJSON);

  document.getElementById('btn-reset-demo-data')?.addEventListener('click', async () => {
    if (!window.confirm('Yakin ingin menghapus seluruh riwayat Invoice & Kwitansi di Database Cloud?')) return;
    await Promise.all([
      supabaseClient.from('receipts').delete().neq('id', ''),
      supabaseClient.from('invoices').delete().neq('id', '')
    ]);
    appState.receipts = [];
    appState.invoices = [];
    refreshAllViews();
    resetCreatorForm();
    resetInvoiceForm();
    showToast('Seluruh riwayat transaksi di database telah dikosongkan.');
  });
}

// ============================================================================
// 12. SPA NAVIGATION & MOBILE SIDEBAR
// ============================================================================
function navigateToRoute(routeKey) {
  if (!ROUTE_META[routeKey]) return;

  appState.currentRoute = routeKey;
  const navItems = document.querySelectorAll('.nav-item');
  const viewSections = document.querySelectorAll('.view-section');
  const pageTitleEl = document.getElementById('page-title');
  const pageSubtitleEl = document.getElementById('page-subtitle');

  navItems.forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-route') === routeKey);
  });

  viewSections.forEach((section) => {
    section.classList.toggle('active', section.id === `view-${routeKey}`);
  });

  if (pageTitleEl) pageTitleEl.textContent = ROUTE_META[routeKey].title;
  if (pageSubtitleEl) pageSubtitleEl.textContent = ROUTE_META[routeKey].subtitle;

  if (routeKey === 'dashboard') renderAllCalendars();
  if (routeKey === 'schedules') {
    if (!editingBookingId) {
      syncScheduleDateInputs(activeBookingDate);
    }
    evaluateBookingFormConflicts();
  }
  if (routeKey === 'calculator') {
    renderFareCalculatorResult();
  }
  if (routeKey === 'tariffs') {
    renderTariffTable();
  }
  if (routeKey === 'create-receipt') syncLivePreview();
  if (routeKey === 'create-invoice') {
    syncInvoiceLivePreview();
    evaluateInvoiceUnitConflict();
  }
  if (routeKey === 'maintenance') {
    renderFleetReminders();
    renderMaintenanceTable();
  }

  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-overlay')?.classList.remove('active');
  document.body.style.overflow = '';
}

function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const routeTriggers = document.querySelectorAll('[data-route-trigger]');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const openSidebarBtn = document.getElementById('open-sidebar-btn');
  const closeSidebarBtn = document.getElementById('close-sidebar-btn');

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => navigateToRoute(btn.getAttribute('data-route')));
  });

  routeTriggers.forEach((trigger) => {
    trigger.addEventListener('click', () => navigateToRoute(trigger.getAttribute('data-route-trigger')));
  });

  openSidebarBtn?.addEventListener('click', () => {
    sidebar?.classList.add('open');
    overlay?.classList.add('active');
    document.body.style.overflow = 'hidden';
  });

  const closeSidebar = () => {
    sidebar?.classList.remove('open');
    overlay?.classList.remove('active');
    document.body.style.overflow = '';
  };

  closeSidebarBtn?.addEventListener('click', closeSidebar);
  overlay?.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSidebar();
      document.getElementById('receipt-modal')?.classList.remove('active');
      closeBookingDetailPopup();
    }
  });
}

function refreshAllViews() {
  renderHeaderAndIdentity();
  renderDashboard();
  renderInvoiceTable();
  renderHistoryTable();
  renderFleetReminders();
  renderMaintenanceTable();
  renderTariffTable();
  renderAllCalendars();
  if (typeof renderFareCalculatorResult === 'function') {
    renderFareCalculatorResult();
  }
}

async function deleteCompliance(unit) {
  if (!unit) return;

  const ok = confirm(`Hapus data Pajak & KIR untuk ${unit}?`);
  if (!ok) return;

  const { error } = await supabaseClient
    .from('fleet_compliance')
    .delete()
    .eq('fleet_unit', unit);

  if (error) {
    console.error('Gagal hapus fleet_compliance:', error);
    showToast(`Gagal menghapus data ${unit}: ${error.message}`);
    return;
  }

  delete appState.compliance[unit];
  const compUnitSelect = document.getElementById('comp-unit');
  if (compUnitSelect && compUnitSelect.value === unit) {
    populateComplianceInputs(unit);
  }
  refreshAllViews();
  showToast(`Data Pajak & KIR untuk ${unit} berhasil dihapus.`);
}

document.getElementById('fleet-reminder-grid')?.addEventListener('click', (event) => {
  const btn = event.target.closest('.btn-delete-comp');
  if (!btn) return;

  const unit = btn.getAttribute('data-unit');
  deleteCompliance(unit);
});

// ============================================================================
// 13. KALENDER BOOKING REALTIME, NAVIGASI BULAN, CEK BENTROK & POP UP DETAIL
// ============================================================================
let scheduledDatesSet = new Set();
let schedulesByDateMap = new Map();
let activeBookingDate = getLocalDateString(new Date());
let calendarCursorDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let scheduleChannelSubscribed = false;
let editingBookingId = null;
let calendarDelegationBound = false;
let popupControlsBound = false;
let monthPickerEventBound = false;

function getLocalDateString(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function syncScheduleDateInputs(dateStr) {
  const startInput = document.getElementById('bookingStartDateInput');
  const endInput = document.getElementById('bookingEndDateInput');
  if (startInput && !startInput.value) {
    startInput.value = dateStr;
  }
  if (endInput) {
    endInput.min = startInput?.value || dateStr;
    if (!endInput.value || endInput.value < (startInput?.value || dateStr)) {
      endInput.value = startInput?.value || dateStr;
    }
  }
}

function formatBookingRecord(row, startISO = '', endISO = '') {
  let customer = (row.customer_name || row.client_name || '').trim();
  let pickup = (row.pickup || row.pickup_location || '').trim();
  let destination = (row.destination || row.drop_location || '').trim();
  const rawUnit = Array.isArray(row.fleet_units)
    ? row.fleet_units.join(', ')
    : (row.fleet_unit || row.unit || '');
  let unit = String(rawUnit).trim();
  let driver = (row.driver_name || row.driver || '').trim();
  const notes = (row.notes || '').trim();

  if (!customer && !pickup && !destination && !unit && notes.includes('|')) {
    notes.split('|').forEach((segment) => {
      const part = segment.trim();
      if (part.startsWith('Pelanggan:')) {
        customer = part.replace('Pelanggan:', '').trim();
      } else if (part.startsWith('Rute:')) {
        const ruteVal = part.replace('Rute:', '').trim();
        if (ruteVal.includes('->')) {
          const [p, d] = ruteVal.split('->');
          pickup = (p || '').trim();
          destination = (d || '').trim();
        } else {
          pickup = ruteVal;
        }
      } else if (part.startsWith('Armada:')) {
        unit = part.replace('Armada:', '').trim();
      } else if (part.startsWith('Driver:')) {
        driver = part.replace('Driver:', '').trim();
      }
    });
  }

  const routePart = pickup && destination
    ? `${pickup} -> ${destination}`
    : (pickup || destination || '');

  const chipParts = [];
  if (customer) chipParts.push(customer);
  if (unit) chipParts.push(unit);
  else if (routePart) chipParts.push(routePart);
  const chipLabel = chipParts.join(' • ') || notes || row.route_or_unit || 'Jadwal Booking Armada';

  const detailParts = [];
  if (customer) detailParts.push(`Pelanggan: ${customer}`);
  if (routePart) detailParts.push(`Rute: ${routePart}`);
  if (unit) detailParts.push(`Armada: ${unit}`);
  if (driver) detailParts.push(`Driver: ${driver}`);
  const detailLabel = detailParts.join(' | ') || notes || row.route_or_unit || 'Jadwal Booking Armada';

  const cleanStart = startISO || String(row.start_date || row.trip_date || '').slice(0, 10);
  const cleanEnd = endISO || String(row.end_date || row.start_date || row.trip_date || '').slice(0, 10) || cleanStart;

  return {
    id: row.id ?? '',
    startDate: cleanStart,
    endDate: cleanEnd,
    customer,
    pickup,
    destination,
    unit,
    driver,
    chipLabel,
    detailLabel
  };
}

function parseIndonesianMonth(monthStr) {
  if (!monthStr) return null;
  const key = String(monthStr).trim().toLowerCase();
  const map = {
    jan: 0, januari: 0, january: 0,
    feb: 1, februari: 1, february: 1,
    mar: 2, maret: 2, march: 2,
    apr: 3, april: 3,
    mei: 4, may: 4,
    jun: 5, juni: 5, june: 5,
    jul: 6, juli: 6, july: 6,
    agu: 7, ags: 7, agustus: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    okt: 9, oktober: 9, october: 9,
    nov: 10, november: 10,
    des: 11, desember: 11, dec: 11, december: 11
  };
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}

function resolveScheduleDateRange(row, startISO, rawEndISO) {
  const start = parseISODate(startISO);
  if (!start) return { startISO: '', endISO: '' };

  const end = parseISODate(rawEndISO);
  if (end && end >= start) {
    return {
      startISO: getLocalDateString(start),
      endISO: getLocalDateString(end)
    };
  }

  const combinedText = `${row.duration || ''} ${row.notes || ''} ${row.route_or_unit || ''}`;

  const rangeMatch = combinedText.match(
    /(\d{1,2})\s*(?:([A-Za-z]+))?\s*(?:-|–|—|s\/d|sd|to)\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i
  );
  if (rangeMatch) {
    const d1 = Number(rangeMatch[1]);
    const m1 = rangeMatch[2] ? parseIndonesianMonth(rangeMatch[2]) : parseIndonesianMonth(rangeMatch[4]);
    const d2 = Number(rangeMatch[3]);
    const m2 = parseIndonesianMonth(rangeMatch[4]);
    const y2 = Number(rangeMatch[5]);

    if (m1 !== null && m2 !== null) {
      const candidateEnd = new Date(y2, m2, d2);
      if (!Number.isNaN(candidateEnd.getTime()) && candidateEnd >= start) {
        return {
          startISO: getLocalDateString(start),
          endISO: getLocalDateString(candidateEnd)
        };
      }
    }
  }

  const daysMatch = combinedText.match(/(\d+)\s*hari/i);
  if (daysMatch) {
    const daysCount = Math.max(1, Number(daysMatch[1]) || 1);
    const computedEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (daysCount - 1));
    return {
      startISO: getLocalDateString(start),
      endISO: getLocalDateString(computedEnd)
    };
  }

  return {
    startISO: getLocalDateString(start),
    endISO: getLocalDateString(start)
  };
}

function expandDateRange(startISO, endISO) {
  const start = parseISODate(startISO);
  if (!start) return [];
  const end = parseISODate(endISO) || start;
  const effectiveEnd = end < start ? start : end;

  const dates = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const limit = new Date(effectiveEnd.getFullYear(), effectiveEnd.getMonth(), effectiveEnd.getDate());
  let guard = 0;

  while (cursor <= limit && guard < 366) {
    dates.push(getLocalDateString(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }

  return dates;
}

function findScheduleConflicts(startISO, endISO, selectedUnits = [], ignoreScheduleId = null) {
  const units = Array.isArray(selectedUnits)
    ? selectedUnits.map((u) => String(u).trim()).filter(Boolean)
    : [String(selectedUnits || '').trim()].filter(Boolean);

  if (!startISO || units.length === 0) return [];

  const rangeDates = expandDateRange(startISO, endISO || startISO);
  const conflictMap = new Map();

  rangeDates.forEach((dateStr) => {
    const dayEntries = schedulesByDateMap.get(dateStr) || [];
    dayEntries.forEach((entry) => {
      if (ignoreScheduleId && String(entry.id) === String(ignoreScheduleId)) {
        return;
      }

      const bookedUnits = String(entry.unit || '')
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean);

      const overlappingUnits = units.filter((u) => bookedUnits.includes(u));
      if (overlappingUnits.length === 0) return;

      const key = `${entry.id ?? dateStr}-${overlappingUnits.join('|')}`;
      if (!conflictMap.has(key)) {
        conflictMap.set(key, {
          scheduleId: entry.id,
          units: overlappingUnits,
          customer: entry.customer || 'Booking Lain',
          dates: [dateStr],
          startDate: entry.startDate || dateStr,
          endDate: entry.endDate || entry.startDate || dateStr
        });
      } else {
        const existing = conflictMap.get(key);
        if (!existing.dates.includes(dateStr)) {
          existing.dates.push(dateStr);
        }
      }
    });
  });

  return Array.from(conflictMap.values());
}

function getFleetAvailabilityForRange(startISO, endISO, ignoreScheduleId = null) {
  const cleanStart = startISO || activeBookingDate;
  const rawEnd = endISO || cleanStart;
  const cleanEnd = rawEnd < cleanStart ? cleanStart : rawEnd;

  return FLEET_UNITS.map((unitName) => {
    const conflicts = findScheduleConflicts(cleanStart, cleanEnd, [unitName], ignoreScheduleId);
    const isAvailable = conflicts.length === 0;
    const bookedBy = conflicts.map((c) => {
      const dateLabel = c.dates.length > 1
        ? `${formatShortDateID(c.dates[0])}–${formatShortDateID(c.dates[c.dates.length - 1])}`
        : formatShortDateID(c.dates[0]);
      return `${c.customer} (${dateLabel})`;
    });

    return {
      unit: unitName,
      available: isAvailable,
      bookedBy
    };
  });
}

function renderAvailableFleetBox(containerId, startISO, endISO, ignoreScheduleId = null) {
  const box = document.getElementById(containerId);
  if (!box) return;

  if (!startISO) {
    box.innerHTML = '';
    return;
  }

  const list = getFleetAvailabilityForRange(startISO, endISO || startISO, ignoreScheduleId);
  const availableCount = list.filter((item) => item.available).length;

  const chipsHtml = list
    .map((item) => {
      if (item.available) {
        return `
          <span style="display:inline-flex; align-items:center; gap:6px; padding:5px 10px; border-radius:999px; font-size:0.75rem; font-weight:600; background:#ECFDF5; color:#065F46; border:1px solid #A7F3D0;">
            <span>●</span>
            <span>${escapeHTMLText(item.unit)} — Tersedia</span>
          </span>
        `;
      }
      return `
        <span style="display:inline-flex; align-items:center; gap:6px; padding:5px 10px; border-radius:999px; font-size:0.75rem; font-weight:600; background:#FEF2F2; color:#991B1B; border:1px solid #FECACA;" title="${escapeHTMLText(item.bookedBy.join(', '))}">
          <span>●</span>
          <span>${escapeHTMLText(item.unit)} — Terpakai (${escapeHTMLText(item.bookedBy.join(', '))})</span>
        </span>
      `;
    })
    .join('');

  box.innerHTML = `
    <div style="padding:10px 12px; border-radius:10px; border:1px solid #E2E8F0; background:#F8FAFC;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; font-size:0.78rem; color:#334155;">
        <strong>Status Armada (${availableCount}/${list.length} Tersedia)</strong>
        <span style="color:#64748B;">${escapeHTMLText(buildAutoScheduleText(startISO, endISO || startISO))}</span>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:6px;">
        ${chipsHtml}
      </div>
    </div>
  `;
}

function renderScheduleConflictAlert(containerId, conflicts) {
  const box = document.getElementById(containerId);
  if (!box) return;

  if (!conflicts || conflicts.length === 0) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }

  const itemsHtml = conflicts
    .map((c) => {
      const dateSummary = c.dates.length > 1
        ? `${formatShortDateID(c.dates[0])} s/d ${formatShortDateID(c.dates[c.dates.length - 1])} (${c.dates.length} hari)`
        : formatShortDateID(c.dates[0]);

      return `
        <li>
          <strong>${escapeHTMLText(c.units.join(', '))}</strong> sudah terjadwal untuk
          <strong>${escapeHTMLText(c.customer)}</strong> pada <span>${escapeHTMLText(dateSummary)}</span>.
        </li>
      `;
    })
    .join('');

  box.style.display = 'block';
  box.innerHTML = `
    <div style="padding:10px 12px; border-radius:8px; border:1px solid #F59E0B; background:#FFFBEB; color:#92400E; font-size:0.8rem;">
      <div style="font-weight:700; margin-bottom:4px;">Peringatan Bentrok Jadwal Armada:</div>
      <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:2px;">
        ${itemsHtml}
      </ul>
    </div>
  `;
}

function evaluateBookingFormConflicts() {
  const form = document.getElementById('bookingScheduleForm');
  const startInput = document.getElementById('bookingStartDateInput');
  const endInput = document.getElementById('bookingEndDateInput');
  const submitBtn = form?.querySelector('button[type="submit"]');
  if (!form || !startInput) return [];

  const startDate = startInput.value || activeBookingDate;
  const rawEndDate = endInput?.value || startDate;
  const endDate = rawEndDate < startDate ? startDate : rawEndDate;
  const selectedUnits = Array.from(form.querySelectorAll('input[name="fleet_units"]:checked'))
    .map((cb) => cb.value.trim())
    .filter(Boolean);

  renderAvailableFleetBox('bookingAvailableFleetBox', startDate, endDate, editingBookingId);

  const conflicts = findScheduleConflicts(startDate, endDate, selectedUnits, editingBookingId);
  renderScheduleConflictAlert('bookingConflictAlert', conflicts);

  if (submitBtn) {
    const isBlocked = conflicts.length > 0;
    submitBtn.disabled = isBlocked;
    submitBtn.style.opacity = isBlocked ? '0.5' : '1';
    submitBtn.style.cursor = isBlocked ? 'not-allowed' : 'pointer';
  }

  return conflicts;
}

function evaluateInvoiceUnitConflict() {
  const startDate = document.getElementById('inv-start-date')?.value;
  const rawEndDate = document.getElementById('inv-end-date')?.value || startDate;
  const endDate = rawEndDate < startDate ? startDate : rawEndDate;
  const unit = document.getElementById('inv-unit')?.value;

  renderAvailableFleetBox('invAvailableFleetBox', startDate, endDate, null);

  const conflicts = findScheduleConflicts(startDate, endDate, unit ? [unit] : [], null);
  renderScheduleConflictAlert('invConflictAlert', conflicts);
}

function setBookingEditBannerUI(isEditing, infoText = '') {
  const banner = document.getElementById('bookingEditBanner');
  const labelEl = document.getElementById('bookingEditLabel');
  const form = document.getElementById('bookingScheduleForm');
  const submitBtn = form?.querySelector('button[type="submit"]');

  if (banner) banner.style.display = isEditing ? 'flex' : 'none';
  if (labelEl) labelEl.textContent = infoText || '-';
  if (submitBtn) {
    submitBtn.textContent = isEditing ? 'Simpan Perubahan Jadwal' : 'Simpan Jadwal Booking';
  }
}

function resetBookingScheduleFormState(targetDate = activeBookingDate) {
  const form = document.getElementById('bookingScheduleForm');
  editingBookingId = null;
  setBookingEditBannerUI(false);

  if (form) form.reset();

  const startInput = document.getElementById('bookingStartDateInput');
  const endInput = document.getElementById('bookingEndDateInput');
  const cleanDate = targetDate || getLocalDateString(new Date());

  if (startInput) startInput.value = cleanDate;
  if (endInput) {
    endInput.min = cleanDate;
    endInput.value = cleanDate;
  }
  evaluateBookingFormConflicts();
}

function findScheduleRecordById(scheduleId, dateStr = '') {
  if (!scheduleId) return null;

  if (dateStr && schedulesByDateMap.has(dateStr)) {
    const foundInDate = (schedulesByDateMap.get(dateStr) || []).find(
      (item) => String(item.id) === String(scheduleId)
    );
    if (foundInDate) return foundInDate;
  }

  for (const entries of schedulesByDateMap.values()) {
    const found = (entries || []).find((item) => String(item.id) === String(scheduleId));
    if (found) return found;
  }

  return null;
}

window.startEditBookingSchedule = function (scheduleId, dateStr = activeBookingDate) {
  if (!scheduleId) {
    showToast('ID jadwal booking tidak ditemukan.');
    return;
  }

  const rec = findScheduleRecordById(scheduleId, dateStr);
  if (!rec) {
    showToast('Data jadwal booking tidak ditemukan.');
    return;
  }

  closeBookingDetailPopup();
  navigateToRoute('schedules');

  editingBookingId = rec.id;
  const sDate = rec.startDate || dateStr || getLocalDateString(new Date());
  const eDate = rec.endDate || sDate;

  setBookingEditBannerUI(
    true,
    `${rec.customer || 'Pelanggan'} • ${formatDateID(sDate)}`
  );

  const form = document.getElementById('bookingScheduleForm');
  const customerInput = document.getElementById('bookingCustomerInput');
  const driverInput = document.getElementById('bookingDriverInput');
  const pickupInput = document.getElementById('bookingPickupInput');
  const destInput = document.getElementById('bookingDestinationInput');
  const startInput = document.getElementById('bookingStartDateInput');
  const endInput = document.getElementById('bookingEndDateInput');

  if (customerInput) customerInput.value = rec.customer || '';
  if (driverInput) driverInput.value = rec.driver || '';
  if (pickupInput) pickupInput.value = rec.pickup || '';
  if (destInput) destInput.value = rec.destination || '';

  if (startInput) startInput.value = sDate;
  if (endInput) {
    endInput.min = sDate;
    endInput.value = eDate;
  }

  const selectedUnits = String(rec.unit || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  if (form) {
    form.querySelectorAll('input[name="fleet_units"]').forEach((cb) => {
      cb.checked = selectedUnits.includes(cb.value.trim());
    });
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  evaluateBookingFormConflicts();
  customerInput?.focus();
  showToast('Mode edit jadwal aktif. Ubah data lalu klik Simpan Perubahan Jadwal.');
};

window.deleteBookingSchedule = async function (scheduleId, dateStr = activeBookingDate) {
  if (!scheduleId) {
    showToast('ID jadwal tidak ditemukan.');
    return;
  }

  if (!window.confirm('Hapus jadwal booking ini dari database?')) return;

  const { error } = await supabaseClient
    .from('schedules')
    .delete()
    .eq('id', scheduleId);

  if (error) {
    console.error('Gagal menghapus jadwal booking:', error);
    showToast(`Gagal menghapus jadwal: ${error.message}`);
    return;
  }

  if (String(editingBookingId) === String(scheduleId)) {
    resetBookingScheduleFormState(dateStr);
  }

  await refreshScheduledDates();
  evaluateBookingFormConflicts();
  evaluateInvoiceUnitConflict();

  const remaining = schedulesByDateMap.get(dateStr) || [];
  if (remaining.length > 0) {
    openBookingDetailPopup(dateStr);
  } else {
    closeBookingDetailPopup();
  }

  showToast('Jadwal booking berhasil dihapus.');
};

function ensureBookingDetailPopup() {
  let backdrop = document.getElementById('bookingDetailPopup');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'bookingDetailPopup';
    backdrop.className = 'booking-popup-backdrop no-print';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'bookingPopupTitle');
    backdrop.innerHTML = `
      <div class="booking-popup-card">
        <div class="booking-popup-header">
          <div>
            <span class="booking-popup-badge">Jadwal Keberangkatan</span>
            <h4 id="bookingPopupTitle" class="booking-popup-title">-</h4>
          </div>
          <button type="button" id="bookingPopupCloseBtn" class="booking-popup-close" aria-label="Tutup">&times;</button>
        </div>
        <div id="bookingPopupBody" class="booking-popup-body"></div>
        <div class="booking-popup-footer">
          <button type="button" id="bookingPopupAddBtn" class="btn-primary">+ Tambah Jadwal di Tanggal Ini</button>
          <button type="button" id="bookingPopupDoneBtn" class="btn-secondary">Tutup</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
  }

  if (!popupControlsBound) {
    popupControlsBound = true;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeBookingDetailPopup();
    });

    document.getElementById('bookingPopupCloseBtn')?.addEventListener('click', closeBookingDetailPopup);
    document.getElementById('bookingPopupDoneBtn')?.addEventListener('click', closeBookingDetailPopup);

    document.getElementById('bookingPopupAddBtn')?.addEventListener('click', () => {
      const selectedDate = activeBookingDate;
      closeBookingDetailPopup();
      resetBookingScheduleFormState(selectedDate);
      navigateToRoute('schedules');
      document.getElementById('bookingCustomerInput')?.focus();
    });
  }

  return backdrop;
}

function closeBookingDetailPopup() {
  const backdrop = document.getElementById('bookingDetailPopup');
  if (backdrop) {
    backdrop.classList.remove('active');
    backdrop.style.setProperty('display', 'none', 'important');
  }
}

function openBookingDetailPopup(dateStr) {
  const backdrop = ensureBookingDetailPopup();
  const titleEl = document.getElementById('bookingPopupTitle');
  const bodyEl = document.getElementById('bookingPopupBody');

  const dateLabel = formatDateID(dateStr);
  const items = schedulesByDateMap.get(dateStr) || [];

  if (titleEl) titleEl.textContent = dateLabel;
  if (!bodyEl) return;

  if (items.length === 0) {
    bodyEl.innerHTML = `
      <div class="booking-popup-empty">
        Belum ada jadwal booking armada pada tanggal <strong>${escapeHTMLText(dateLabel)}</strong>.
      </div>
    `;
  } else {
    bodyEl.innerHTML = items.map((entry, idx) => {
      const rec = typeof entry === 'string' ? { detailLabel: entry } : entry;
      const hasStructuredFields = Boolean(rec.customer || rec.pickup || rec.destination || rec.unit || rec.driver);
      const customerText = rec.customer || `Booking #${idx + 1}`;
      const routeText = rec.pickup && rec.destination
        ? `${rec.pickup} → ${rec.destination}`
        : (rec.pickup || rec.destination || '-');
      const safeId = escapeJSString(rec.id ?? '');
      const safeDate = escapeJSString(dateStr);
      const hasId = rec.id !== '' && rec.id !== undefined && rec.id !== null;
      const rangeText = rec.startDate && rec.endDate && rec.startDate !== rec.endDate
        ? `${formatShortDateID(rec.startDate)} – ${formatShortDateID(rec.endDate)}`
        : formatShortDateID(rec.startDate || dateStr);

      return `
        <div class="booking-popup-item">
          <div class="booking-popup-item-top">
            <div style="flex:1; min-width:0;">
              <span class="booking-popup-customer">${escapeHTMLText(customerText)}</span>
              <span style="display:block; font-size:12px; color:#64748b; margin-top:2px;">Periode: ${escapeHTMLText(rangeText)}</span>
            </div>
            ${hasId
              ? `<div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                  <button type="button" class="booking-popup-edit-btn" onclick="closeBookingDetailPopup(); openDispatchModal('${safeDate}', '${safeId}')">Surat Jalan</button>
                  <button type="button" class="booking-popup-edit-btn" onclick="startEditBookingSchedule('${safeId}', '${safeDate}')">Edit</button>
                  <button type="button" class="booking-popup-delete-btn" onclick="deleteBookingSchedule('${safeId}', '${safeDate}')">Hapus</button>
                </div>`
              : ''}
          </div>
          ${rec.unit
            ? `<div style="margin-top:8px;">
                <span class="booking-popup-fleet-pill">${escapeHTMLText(rec.unit)}</span>
              </div>`
            : ''}
          <div class="booking-popup-meta">
            ${hasStructuredFields
              ? `
                ${(rec.pickup || rec.destination) ? `<span><strong>Rute:</strong> ${escapeHTMLText(routeText)}</span>` : ''}
                <span><strong>Driver:</strong> ${escapeHTMLText(rec.driver || 'Belum ditentukan')}</span>
              `
              : `<span>${escapeHTMLText(rec.detailLabel || '')}</span>`
            }
          </div>
        </div>
      `;
    }).join('');
  }

  backdrop.classList.add('active');
  backdrop.style.setProperty('display', 'flex', 'important');
  backdrop.style.setProperty('z-index', '999999', 'important');
}

function handleCalendarDateSelection(dateStr, shouldOpenPopup = true) {
  if (!dateStr) return;
  activeBookingDate = dateStr;

  if (!editingBookingId) {
    const startInput = document.getElementById('bookingStartDateInput');
    const endInput = document.getElementById('bookingEndDateInput');
    if (startInput) startInput.value = dateStr;
    if (endInput) {
      endInput.min = dateStr;
      if (!endInput.value || endInput.value < dateStr) endInput.value = dateStr;
    }
    evaluateBookingFormConflicts();
  }

  document.querySelectorAll('.cal-date-btn.is-active').forEach((el) => {
    el.classList.remove('is-active');
  });
  document.querySelectorAll(`.cal-date-btn[data-date="${dateStr}"]`).forEach((el) => {
    el.classList.add('is-active');
  });

  renderSelectedDateDetails();

  if (shouldOpenPopup) {
    openBookingDetailPopup(dateStr);
  }
}

function setupCalendarEventDelegation() {
  if (calendarDelegationBound) return;
  calendarDelegationBound = true;

  document.addEventListener('click', (event) => {
    const dateBtn = event.target.closest('.cal-date-btn[data-date]');
    if (!dateBtn) return;
    const dateStr = dateBtn.getAttribute('data-date');
    if (!dateStr) return;
    event.preventDefault();
    handleCalendarDateSelection(dateStr, true);
  });
}

function renderSelectedDateDetails() {
  const detailContainers = document.querySelectorAll('#bookingScheduleList, .js-schedule-details');
  if (detailContainers.length === 0) return;

  const items = schedulesByDateMap.get(activeBookingDate) || [];
  const dateLabel = formatDateID(activeBookingDate);
  const safeActiveDate = escapeJSString(activeBookingDate);

  const html = items.length > 0
    ? `
      <div class="selected-schedule-header">
        <strong>Jadwal ${escapeHTMLText(dateLabel)}</strong>
        <span>${items.length} jadwal</span>
      </div>
      <ul class="selected-schedule-items">
        ${items.map((entry) => {
          const rec = typeof entry === 'string' ? { detailLabel: entry } : entry;
          const safeId = escapeJSString(rec.id ?? '');
          const hasId = rec.id !== '' && rec.id !== undefined && rec.id !== null;
          return `
            <li style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span>${escapeHTMLText(rec.detailLabel || entry)}</span>
              ${hasId
                ? `<div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                    <button type="button" class="booking-popup-edit-btn" onclick="openDispatchModal('${safeActiveDate}', '${safeId}')">Surat Jalan</button>
                    <button type="button" class="booking-popup-edit-btn" onclick="startEditBookingSchedule('${safeId}', '${safeActiveDate}')">Edit</button>
                    <button type="button" class="booking-popup-delete-btn" onclick="deleteBookingSchedule('${safeId}', '${safeActiveDate}')">Hapus</button>
                  </div>`
                : ''}
            </li>
          `;
        }).join('')}
      </ul>
    `
    : `<div class="selected-schedule-empty">Tidak ada jadwal booking pada <strong>${escapeHTMLText(dateLabel)}</strong>.</div>`;

  detailContainers.forEach((el) => {
    el.innerHTML = html;
  });
}

function setCalendarMonthYear(targetMonth, targetYear) {
  const m = Number(targetMonth);
  const y = Number(targetYear);
  if (Number.isNaN(m) || Number.isNaN(y) || m < 0 || m > 11) return;

  calendarCursorDate = new Date(y, m, 1);
  renderAllCalendars(y, m);
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

window.renderScheduleCalendar = function (targetMonth, targetYear) {
  setCalendarMonthYear(targetMonth, targetYear);
};

function shiftCalendarMonth(monthDelta) {
  const nextDate = new Date(
    calendarCursorDate.getFullYear(),
    calendarCursorDate.getMonth() + monthDelta,
    1
  );
  setCalendarMonthYear(nextDate.getMonth(), nextDate.getFullYear());
}

function setupCalendarMonthNavigation() {
  const prevBtn = document.getElementById('btn-cal-prev-month');
  const nextBtn = document.getElementById('btn-cal-next-month');

  if (prevBtn && prevBtn.dataset.bound !== 'true') {
    prevBtn.dataset.bound = 'true';
    prevBtn.addEventListener('click', () => shiftCalendarMonth(-1));
  }

  if (nextBtn && nextBtn.dataset.bound !== 'true') {
    nextBtn.dataset.bound = 'true';
    nextBtn.addEventListener('click', () => shiftCalendarMonth(1));
  }

  if (!monthPickerEventBound) {
    monthPickerEventBound = true;
    document.addEventListener('vikensa:calendar-month-change', (e) => {
      const detail = e.detail || {};
      if (typeof detail.month === 'number' && typeof detail.year === 'number') {
        setCalendarMonthYear(detail.month, detail.year);
      }
    });
  }
}

function renderAllCalendars(
  year = calendarCursorDate.getFullYear(),
  month = calendarCursorDate.getMonth()
) {
  calendarCursorDate = new Date(year, month, 1);

  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const monthText = `${months[month]} ${year}`;
  const totalDays = new Date(year, month + 1, 0).getDate();
  const mondayFirstOffset = (new Date(year, month, 1).getDay() + 6) % 7;

  document.querySelectorAll('.js-calendar-month, .booking-month-label').forEach((el) => {
    el.textContent = monthText;
  });

  document.querySelectorAll('.js-schedule-calendar, .calendar-dates-grid').forEach((gridEl) => {
    let wrapper = gridEl.parentElement;
    if (!wrapper || !wrapper.classList.contains('schedule-calendar-wrapper')) {
      wrapper = document.createElement('div');
      wrapper.className = 'schedule-calendar-wrapper';
      gridEl.parentNode.insertBefore(wrapper, gridEl);

      const weekdaysEl = document.createElement('div');
      weekdaysEl.className = 'schedule-weekdays';
      weekdaysEl.innerHTML =
        '<span>Senin</span><span>Selasa</span><span>Rabu</span><span>Kamis</span><span>Jumat</span><span>Sabtu</span><span>Minggu</span>';
      wrapper.appendChild(weekdaysEl);
      wrapper.appendChild(gridEl);
    }

    gridEl.innerHTML = '';

    for (let empty = 0; empty < mondayFirstOffset; empty++) {
      const spacer = document.createElement('div');
      spacer.className = 'cal-date-empty';
      gridEl.appendChild(spacer);
    }

    for (let day = 1; day <= totalDays; day++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const dateStr = `${year}-${mm}-${dd}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-date-btn';
      btn.dataset.date = dateStr;

      const dayItems = schedulesByDateMap.get(dateStr) || [];
      const tooltipLines = dayItems.map((entry) => entry.detailLabel || entry);
      btn.title = tooltipLines.length > 0 ? `${dateStr} — ${tooltipLines.join(' | ')}` : dateStr;

      const maxVisibleChips = 2;
      const visibleChips = dayItems.slice(0, maxVisibleChips);
      const extraCount = dayItems.length - visibleChips.length;

      const chipsHTML = visibleChips.length > 0
        ? `<div class="cal-event-list">
            ${visibleChips.map((entry) => `<span class="cal-event-chip">${escapeHTMLText(entry.chipLabel || entry)}</span>`).join('')}
            ${extraCount > 0 ? `<span class="cal-event-more">+${extraCount} lagi</span>` : ''}
          </div>`
        : '';

      btn.innerHTML = `<span class="cal-day-num">${day}</span>${chipsHTML}`;

      if (scheduledDatesSet.has(dateStr)) {
        btn.classList.add('has-schedule');
      }
      if (dateStr === activeBookingDate) {
        btn.classList.add('is-active');
      }

      gridEl.appendChild(btn);
    }

    const totalCells = mondayFirstOffset + totalDays;
    const trailingEmpty = (7 - (totalCells % 7)) % 7;
    for (let t = 0; t < trailingEmpty; t++) {
      const endSpacer = document.createElement('div');
      endSpacer.className = 'cal-date-empty';
      gridEl.appendChild(endSpacer);
    }
  });

  renderSelectedDateDetails();
}

async function refreshScheduledDates() {
  renderAllCalendars();

  if (typeof supabaseClient === 'undefined' || !supabaseClient) return;

  const { data, error } = await supabaseClient
    .from('schedules')
    .select('*');

  if (error) {
    console.error('Gagal memuat tanggal jadwal:', error);
    return;
  }

  scheduledDatesSet = new Set();
  schedulesByDateMap = new Map();

  (data || []).forEach((row) => {
    if (!row) return;
    const rawStartISO = String(row.start_date || row.trip_date || '').slice(0, 10);
    const rawEndISO = String(row.end_date || '').slice(0, 10);
    if (!rawStartISO) return;

    const { startISO, endISO } = resolveScheduleDateRange(row, rawStartISO, rawEndISO);
    if (!startISO) return;

    const record = formatBookingRecord(row, startISO, endISO);
    const spanDates = expandDateRange(startISO, endISO);

    spanDates.forEach((cleanDate) => {
      scheduledDatesSet.add(cleanDate);
      if (!schedulesByDateMap.has(cleanDate)) {
        schedulesByDateMap.set(cleanDate, []);
      }
      schedulesByDateMap.get(cleanDate).push(record);
    });
  });

  renderAllCalendars();
  evaluateBookingFormConflicts();
  evaluateInvoiceUnitConflict();
  if (typeof renderFareCalculatorResult === 'function') {
    renderFareCalculatorResult();
  }
}

function setupBookingScheduleForm() {
  const form = document.getElementById('bookingScheduleForm');
  if (!form || form.dataset.bound === 'true') return;
  form.dataset.bound = 'true';

  const startInput = document.getElementById('bookingStartDateInput');
  const endInput = document.getElementById('bookingEndDateInput');
  const cancelEditBtn = document.getElementById('btnCancelBookingEdit');

  if (startInput && !startInput.value) {
    startInput.value = activeBookingDate;
  }
  if (endInput) {
    endInput.min = startInput?.value || activeBookingDate;
    if (!endInput.value) endInput.value = startInput?.value || activeBookingDate;
  }

  cancelEditBtn?.addEventListener('click', () => {
    resetBookingScheduleFormState(activeBookingDate);
    showToast('Mode edit jadwal booking dibatalkan.');
  });

  startInput?.addEventListener('change', () => {
    if (!startInput.value) return;
    activeBookingDate = startInput.value;
    const parsedStart = parseISODate(startInput.value);
    if (parsedStart) {
      calendarCursorDate = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), 1);
    }
    if (endInput) {
      endInput.min = startInput.value;
      if (!endInput.value || endInput.value < startInput.value) {
        endInput.value = startInput.value;
      }
    }
    renderAllCalendars();
    evaluateBookingFormConflicts();
  });

  endInput?.addEventListener('change', () => {
    if (startInput?.value && endInput?.value && endInput.value < startInput.value) {
      endInput.value = startInput.value;
    }
    evaluateBookingFormConflicts();
  });

  form.querySelectorAll('input[name="fleet_units"]').forEach((cb) => {
    cb.addEventListener('change', evaluateBookingFormConflicts);
  });

  evaluateBookingFormConflicts();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const customerName = document.getElementById('bookingCustomerInput')?.value?.trim() || '';
    const driverName = document.getElementById('bookingDriverInput')?.value?.trim() || '';
    const pickup = document.getElementById('bookingPickupInput')?.value?.trim() || '';
    const destination = document.getElementById('bookingDestinationInput')?.value?.trim() || '';
    const selectedUnits = Array.from(form.querySelectorAll('input[name="fleet_units"]:checked'))
      .map((cb) => cb.value.trim())
      .filter(Boolean);
    const fleetUnit = selectedUnits.join(', ');
    const startDate = startInput?.value || activeBookingDate;
    const rawEndDate = endInput?.value || startDate;
    const endDate = rawEndDate < startDate ? startDate : rawEndDate;
    const durationText = buildAutoScheduleText(startDate, endDate);

    if (!customerName || !pickup || !destination || !startDate) return;

    if (selectedUnits.length === 0) {
      showToast('Pilih minimal 1 unit armada terlebih dahulu!');
      return;
    }

    const conflicts = evaluateBookingFormConflicts();
    if (conflicts.length > 0) {
      const detail = conflicts
        .map((c) => `• ${c.units.join(', ')} (Pelanggan: ${c.customer})`)
        .join('\n');
      window.alert(
        `Jadwal diblokir! Unit armada berikut sudah terpakai pada tanggal tersebut:\n\n${detail}\n\nSilakan pilih unit armada lain atau ubah tanggal keberangkatan.`
      );
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const formatted = formatBookingRecord({
      customer_name: customerName,
      pickup,
      destination,
      fleet_unit: fleetUnit,
      driver_name: driverName
    });

    const payload = {
      trip_date: startDate,
      start_date: startDate,
      end_date: endDate,
      customer_name: customerName,
      pickup,
      destination,
      fleet_unit: fleetUnit,
      driver_name: driverName || null,
      notes: `${formatted.detailLabel} | Jadwal: ${durationText}`,
      route_or_unit: `${fleetUnit} (${pickup} -> ${destination}) • ${durationText}`
    };

    if (submitBtn) submitBtn.disabled = true;

    try {
      const wasEditing = Boolean(editingBookingId);

      if (wasEditing) {
        let { error } = await supabaseClient
          .from('schedules')
          .update(payload)
          .eq('id', editingBookingId);

        if (error) {
          const fallbackPayload = {
            trip_date: startDate,
            notes: `${formatted.detailLabel} | Jadwal: ${durationText}`,
            route_or_unit: `${fleetUnit} (${pickup} -> ${destination}) • ${durationText}`
          };
          const retry = await supabaseClient
            .from('schedules')
            .update(fallbackPayload)
            .eq('id', editingBookingId);
          error = retry.error;
        }

        if (error) {
          console.error('Gagal memperbarui jadwal:', error);
          showToast(`Gagal memperbarui jadwal: ${error.message}`);
          return;
        }

        resetBookingScheduleFormState(startDate);
        activeBookingDate = startDate;
        const parsedStart = parseISODate(startDate);
        if (parsedStart) {
          calendarCursorDate = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), 1);
        }
        await refreshScheduledDates();
        navigateToRoute('dashboard');
        showToast('Perubahan jadwal booking berhasil disimpan!');
        return;
      }

      let { error } = await supabaseClient
        .from('schedules')
        .insert([payload]);

      if (error) {
        const fallbackPayload = {
          trip_date: startDate,
          notes: `${formatted.detailLabel} | Jadwal: ${durationText}`,
          route_or_unit: `${fleetUnit} (${pickup} -> ${destination}) • ${durationText}`
        };
        const retry = await supabaseClient
          .from('schedules')
          .insert([fallbackPayload]);
        error = retry.error;
      }

      if (error) {
        console.error('Gagal menyimpan jadwal:', error);
        showToast(`Gagal menyimpan jadwal: ${error.message}`);
        return;
      }

      resetBookingScheduleFormState(startDate);
      activeBookingDate = startDate;
      const parsedStart = parseISODate(startDate);
      if (parsedStart) {
        calendarCursorDate = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), 1);
      }
      if (endInput) {
        endInput.min = startDate;
        endInput.value = endDate;
      }
      await refreshScheduledDates();
      showToast('Jadwal booking tersimpan & kalender Dashboard diperbarui!');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      evaluateBookingFormConflicts();
    }
  });
}

function initDashboardLiveCalendar() {
  ensureBookingDetailPopup();
  setupCalendarEventDelegation();
  setupCalendarMonthNavigation();
  renderAllCalendars();
  setupBookingScheduleForm();
  refreshScheduledDates();

  if (typeof supabaseClient !== 'undefined' && supabaseClient && !scheduleChannelSubscribed) {
    scheduleChannelSubscribed = true;
    supabaseClient
      .channel('dashboard-live-calendar')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'schedules' },
        () => {
          refreshScheduledDates();
        }
      )
      .subscribe();
  }
}

// ============================================================================
// 13B. AUTO-FILL DATA PELANGGAN LAMA (INVOICE, KWITANSI & BOOKING)
// ============================================================================
function collectKnownClients() {
  const clientMap = new Map();

  const registerClient = (rawName, rawPhone, sourceLabel) => {
    const name = String(rawName || '').trim();
    const phone = String(rawPhone || '').trim();
    if (!name) return;

    const key = name.toLowerCase();
    if (!clientMap.has(key)) {
      clientMap.set(key, {
        name,
        phone,
        count: 1,
        sources: new Set(sourceLabel ? [sourceLabel] : [])
      });
    } else {
      const existing = clientMap.get(key);
      existing.count += 1;
      if (!existing.phone && phone) {
        existing.phone = phone;
      }
      if (sourceLabel) {
        existing.sources.add(sourceLabel);
      }
    }
  };

  (appState.receipts || []).forEach((r) => {
    registerClient(r.clientName, r.clientPhone, 'Kwitansi');
  });

  (appState.invoices || []).forEach((inv) => {
    registerClient(inv.clientName, inv.clientPhone, 'Invoice');
  });

  if (typeof schedulesByDateMap !== 'undefined' && schedulesByDateMap instanceof Map) {
    const seenScheduleIds = new Set();
    schedulesByDateMap.forEach((entries) => {
      (entries || []).forEach((entry) => {
        const idKey = entry?.id ? `id:${entry.id}` : `lbl:${entry?.detailLabel || ''}`;
        if (seenScheduleIds.has(idKey)) return;
        seenScheduleIds.add(idKey);
        registerClient(entry?.customer, '', 'Booking');
      });
    });
  }

  return Array.from(clientMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function initClientAutoFill() {
  const targets = [
    { nameId: 'inv-client-name', phoneId: 'inv-client-phone', syncFn: syncInvoiceLivePreview },
    { nameId: 'inp-client-name', phoneId: 'inp-client-phone', syncFn: syncLivePreview },
    { nameId: 'bookingCustomerInput', phoneId: '', syncFn: null }
  ];

  let activeDropdown = null;
  let activeInput = null;

  const closeDropdown = () => {
    if (activeDropdown) {
      activeDropdown.remove();
      activeDropdown = null;
      activeInput = null;
    }
  };

  const positionDropdown = (inputEl, dropdownEl) => {
    const rect = inputEl.getBoundingClientRect();
    dropdownEl.style.position = 'fixed';
    dropdownEl.style.left = `${Math.max(12, rect.left)}px`;
    dropdownEl.style.top = `${rect.bottom + 4}px`;
    dropdownEl.style.width = `${Math.max(240, rect.width)}px`;
    dropdownEl.style.zIndex = '10060';
  };

  const openDropdownForInput = (inputEl, phoneEl, syncFn) => {
    const query = (inputEl.value || '').trim().toLowerCase();
    const clients = collectKnownClients().filter((c) => {
      if (!query) return true;
      return c.name.toLowerCase().includes(query) || c.phone.toLowerCase().includes(query);
    }).slice(0, 6);

    closeDropdown();
    if (clients.length === 0) return;

    const dropdown = document.createElement('div');
    dropdown.className = 'client-autofill-dropdown';
    dropdown.style.cssText = `
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-radius: 10px;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16);
      max-height: 240px;
      overflow-y: auto;
      padding: 4px;
    `;

    clients.forEach((client) => {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.style.cssText = `
        width: 100%;
        text-align: left;
        background: transparent;
        border: none;
        border-radius: 8px;
        padding: 8px 10px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 2px;
      `;

      const sourceText = Array.from(client.sources).join(', ');
      itemBtn.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <strong style="font-size:0.84rem; color:#0F2342;">${escapeHTMLText(client.name)}</strong>
          <span style="font-size:0.7rem; color:#64748B;">${escapeHTMLText(sourceText)} (${client.count}x)</span>
        </div>
        ${client.phone ? `<span style="font-size:0.76rem; color:#475569;">WA: ${escapeHTMLText(client.phone)}</span>` : ''}
      `;

      itemBtn.addEventListener('mouseenter', () => {
        itemBtn.style.background = '#FEF3C7';
      });
      itemBtn.addEventListener('mouseleave', () => {
        itemBtn.style.background = 'transparent';
      });

      itemBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        inputEl.value = client.name;
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));

        if (phoneEl && client.phone) {
          const phoneInput = document.getElementById(phoneEl);
          if (phoneInput) {
            phoneInput.value = client.phone;
            phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }

        if (typeof syncFn === 'function') {
          syncFn();
        }

        closeDropdown();
      });

      dropdown.appendChild(itemBtn);
    });

    document.body.appendChild(dropdown);
    positionDropdown(inputEl, dropdown);
    activeDropdown = dropdown;
    activeInput = inputEl;
  };

  targets.forEach(({ nameId, phoneId, syncFn }) => {
    const inputEl = document.getElementById(nameId);
    if (!inputEl || inputEl.dataset.autofillBound === 'true') return;
    inputEl.dataset.autofillBound = 'true';

    inputEl.addEventListener('focus', () => openDropdownForInput(inputEl, phoneId, syncFn));
    inputEl.addEventListener('input', () => openDropdownForInput(inputEl, phoneId, syncFn));
  });

  document.addEventListener('click', (e) => {
    if (!activeDropdown) return;
    if (!activeDropdown.contains(e.target) && e.target !== activeInput) {
      closeDropdown();
    }
  });

  window.addEventListener('resize', () => {
    if (activeDropdown && activeInput) {
      positionDropdown(activeInput, activeDropdown);
    }
  });

  window.addEventListener('scroll', () => {
    if (activeDropdown && activeInput) {
      positionDropdown(activeInput, activeDropdown);
    }
  }, true);
}

// ============================================================================
// 13C. KALKULATOR TARIF SEWA ARMADA & INTEGRASI INVOICE / KWITANSI
// ============================================================================
const DEFAULT_UNIT_RATES = {
  'Toyota Hiace Commuter 14 Seat (V001)': 1350000,
  'Toyota Hiace Commuter 14 Seat (V002)': 1350000,
  'Wuling Confero 7 Seat': 550000,
  'Suzuki Ertiga 7 Seat': 500000
};

function calculateDurationDays(startISO, endISO) {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO || startISO);
  if (!start) return 1;
  const effectiveEnd = !end || end < start ? start : end;
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.max(1, Math.round((effectiveEnd - start) / msPerDay) + 1);
}

function getFareCalculatorState() {
  const unit = document.getElementById('calc-unit')?.value || FLEET_UNITS[0] || '-';
  const startDate = document.getElementById('calc-start-date')?.value || getTodayISO();
  const rawEndDate = document.getElementById('calc-end-date')?.value || startDate;
  const endDate = rawEndDate < startDate ? startDate : rawEndDate;
  const days = calculateDurationDays(startDate, endDate);
  const durationLabel = buildAutoScheduleText(startDate, endDate);

  const dailyRate = Math.max(0, Number(document.getElementById('calc-base-rate')?.value) || 0);
  const extraFee = Math.max(0, Number(document.getElementById('calc-extra-fee')?.value) || 0);
  const discount = Math.max(0, Number(document.getElementById('calc-discount')?.value) || 0);
  const dpPercent = Math.min(100, Math.max(0, Number(document.getElementById('calc-dp-percent')?.value) || 50));
  const route = document.getElementById('calc-route')?.value?.trim() || '-';

  const rentalSubtotal = dailyRate * days;
  const totalAmount = Math.max(0, rentalSubtotal + extraFee - discount);
  const dpAmount = Math.round((totalAmount * dpPercent) / 100);
  const remainingAmount = Math.max(0, totalAmount - dpAmount);

  return {
    unit,
    startDate,
    endDate,
    days,
    durationLabel,
    route,
    dailyRate,
    rentalSubtotal,
    extraFee,
    discount,
    totalAmount,
    dpPercent,
    dpAmount,
    remainingAmount
  };
}

function renderFareCalculatorResult() {
  const calc = getFareCalculatorState();

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('calc-res-duration', calc.durationLabel);
  setText('calc-res-days', `${calc.days} Hari`);
  setText('calc-res-subtotal', formatRupiah(calc.rentalSubtotal));
  setText('calc-res-extra', formatRupiah(calc.extraFee));
  setText('calc-res-discount', `- ${formatRupiah(calc.discount)}`);
  setText('calc-res-total', formatRupiah(calc.totalAmount));
  setText('calc-res-dp', formatRupiah(calc.dpAmount));
  setText('calc-res-remaining', formatRupiah(calc.remainingAmount));
  setText('calc-res-terbilang', terbilang(calc.totalAmount));

  renderAvailableFleetBox('calcAvailableFleetBox', calc.startDate, calc.endDate, null);
  const conflicts = findScheduleConflicts(calc.startDate, calc.endDate, calc.unit ? [calc.unit] : [], null);
  renderScheduleConflictAlert('calcConflictAlert', conflicts);
}

function applyFareToInvoiceForm() {
  const calc = getFareCalculatorState();
  navigateToRoute('create-invoice');
  resetInvoiceForm();

  const unitEl = document.getElementById('inv-unit');
  const startEl = document.getElementById('inv-start-date');
  const endEl = document.getElementById('inv-end-date');
  const routeEl = document.getElementById('inv-route');
  const rentalEl = document.getElementById('inv-rental-fee');
  const extraEl = document.getElementById('inv-extra-fee');
  const dpEl = document.getElementById('inv-dp-percent');
  const notesEl = document.getElementById('inv-notes');

  if (unitEl && Array.from(unitEl.options).some((o) => o.value === calc.unit)) {
    unitEl.value = calc.unit;
  }
  if (startEl) startEl.value = calc.startDate;
  if (endEl) {
    endEl.min = calc.startDate;
    endEl.value = calc.endDate;
  }
  if (routeEl && calc.route !== '-') routeEl.value = calc.route;
  if (rentalEl) rentalEl.value = calc.rentalSubtotal;

  const netExtra = Math.max(0, calc.extraFee - calc.discount);
  if (extraEl) extraEl.value = netExtra;
  if (dpEl) {
    const hasOption = Array.from(dpEl.options).some((o) => Number(o.value) === calc.dpPercent);
    if (hasOption) dpEl.value = String(calc.dpPercent);
  }
  if (notesEl && calc.discount > 0) {
    notesEl.value = `Termasuk potongan/diskon ${formatRupiah(calc.discount)}.`;
  }

  syncInvoiceLivePreview();
  evaluateInvoiceUnitConflict();
  showToast('Hasil kalkulator tarif berhasil diterapkan ke form Invoice.');
}

function applyFareToReceiptForm() {
  const calc = getFareCalculatorState();
  navigateToRoute('create-receipt');
  resetCreatorForm();

  const unitEl = document.getElementById('inp-unit');
  const startEl = document.getElementById('inp-start-date');
  const endEl = document.getElementById('inp-end-date');
  const routeEl = document.getElementById('inp-route');
  const totalEl = document.getElementById('inp-total-amount');
  const paidEl = document.getElementById('inp-paid-amount');
  const notesEl = document.getElementById('inp-notes');

  if (unitEl && Array.from(unitEl.options).some((o) => o.value === calc.unit)) {
    unitEl.value = calc.unit;
  }
  if (startEl) startEl.value = calc.startDate;
  if (endEl) {
    endEl.min = calc.startDate;
    endEl.value = calc.endDate;
  }
  if (routeEl && calc.route !== '-') routeEl.value = calc.route;
  if (totalEl) totalEl.value = calc.totalAmount;
  if (paidEl) paidEl.value = calc.dpAmount;
  if (notesEl && calc.discount > 0) {
    notesEl.value = `Estimasi DP ${calc.dpPercent}% (diskon ${formatRupiah(calc.discount)}).`;
  }

  autoDetectPaymentStatus();
  syncLivePreview();
  showToast('Hasil kalkulator tarif berhasil diterapkan ke form Kwitansi.');
}

function initFareCalculator() {
  const unitEl = document.getElementById('calc-unit');
  const rateEl = document.getElementById('calc-base-rate');
  const startEl = document.getElementById('calc-start-date');
  const endEl = document.getElementById('calc-end-date');
  const today = getTodayISO();

  if (unitEl && unitEl.options.length === 0) {
    FLEET_UNITS.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u;
      opt.textContent = u;
      unitEl.appendChild(opt);
    });
  }

  if (startEl && !startEl.value) startEl.value = today;
  if (endEl) {
    endEl.min = startEl?.value || today;
    if (!endEl.value) endEl.value = startEl?.value || today;
  }

  if (unitEl && rateEl && !rateEl.value) {
    rateEl.value = DEFAULT_UNIT_RATES[unitEl.value] || 0;
  }

  unitEl?.addEventListener('change', () => {
    if (rateEl && DEFAULT_UNIT_RATES[unitEl.value] !== undefined) {
      rateEl.value = DEFAULT_UNIT_RATES[unitEl.value];
    }
    renderFareCalculatorResult();
  });

  startEl?.addEventListener('change', () => {
    if (endEl && startEl.value) {
      endEl.min = startEl.value;
      if (!endEl.value || endEl.value < startEl.value) {
        endEl.value = startEl.value;
      }
    }
    renderFareCalculatorResult();
  });

  ['calc-end-date', 'calc-base-rate', 'calc-extra-fee', 'calc-discount', 'calc-dp-percent', 'calc-route'].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener('input', renderFareCalculatorResult);
    el?.addEventListener('change', renderFareCalculatorResult);
  });

  document.getElementById('btn-calc-reset')?.addEventListener('click', () => {
    const form = document.getElementById('fare-calculator-form');
    if (form) form.reset();
    if (startEl) startEl.value = today;
    if (endEl) {
      endEl.min = today;
      endEl.value = today;
    }
    if (unitEl && rateEl) {
      rateEl.value = DEFAULT_UNIT_RATES[unitEl.value] || 0;
    }
    const dpEl = document.getElementById('calc-dp-percent');
    if (dpEl) dpEl.value = '50';
    renderFareCalculatorResult();
  });

  document.getElementById('btn-calc-apply-invoice')?.addEventListener('click', applyFareToInvoiceForm);
  document.getElementById('btn-calc-apply-receipt')?.addEventListener('click', applyFareToReceiptForm);

  renderFareCalculatorResult();
}

// ============================================================================
// 13D. MASTER DAFTAR TARIF (SUPABASE CRUD + KALKULATOR / INVOICE / KWITANSI)
// ============================================================================
let editingTariffId = null;

function setTariffFormEditMode(isEditing, labelText = '') {
  const banner = document.getElementById('tariff-edit-banner');
  const labelEl = document.getElementById('tariff-edit-label');
  const submitBtn = document.getElementById('btn-tariff-submit');

  if (banner) banner.style.display = isEditing ? 'flex' : 'none';
  if (labelEl) labelEl.textContent = labelText || '-';
  if (submitBtn) submitBtn.textContent = isEditing ? 'Simpan Perubahan Tarif' : 'Simpan Tarif';
}

function resetTariffForm() {
  const form = document.getElementById('tariff-form');
  if (form) form.reset();
  editingTariffId = null;
  const idEl = document.getElementById('tariff-edit-id');
  if (idEl) idEl.value = '';
  const unitEl = document.getElementById('tariff-unit');
  if (unitEl && unitEl.options.length > 0) {
    unitEl.selectedIndex = 0;
  }
  setTariffFormEditMode(false);
}

window.editTariff = function (tariffId) {
  const item = (appState.tariffs || []).find((t) => String(t.id) === String(tariffId));
  if (!item) {
    showToast('Data tarif tidak ditemukan.');
    return;
  }

  navigateToRoute('tariffs');
  editingTariffId = item.id;

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  };

  setVal('tariff-edit-id', item.id);
  setVal('tariff-unit', item.unitName);
  setVal('tariff-package', item.packageName);
  setVal('tariff-duration', item.duration);
  setVal('tariff-route', item.route);
  setVal('tariff-price', item.price);
  setVal('tariff-notes', item.notes);

  setTariffFormEditMode(true, `${item.unitName} • ${item.packageName}`);
  document.getElementById('tariff-package')?.focus();
  showToast('Mode edit tarif aktif.');
};

window.deleteTariff = async function (tariffId) {
  const item = (appState.tariffs || []).find((t) => String(t.id) === String(tariffId));
  if (!item) return;

  if (!window.confirm(`Hapus tarif "${item.packageName}" (${item.unitName})?`)) return;

  const { error } = await supabaseClient.from('tariffs').delete().eq('id', tariffId);
  if (error) {
    console.error('Gagal hapus tarif:', error);
    showToast(`Gagal menghapus tarif: ${error.message}`);
    return;
  }

  if (String(editingTariffId) === String(tariffId)) {
    resetTariffForm();
  }
  appState.tariffs = appState.tariffs.filter((t) => String(t.id) !== String(tariffId));
  renderHeaderAndIdentity();
  renderTariffTable();
  showToast('Tarif berhasil dihapus.');
};

window.useTariffInCalculator = function (tariffId) {
  const item = (appState.tariffs || []).find((t) => String(t.id) === String(tariffId));
  if (!item) return;

  navigateToRoute('calculator');
  const unitEl = document.getElementById('calc-unit');
  const rateEl = document.getElementById('calc-base-rate');
  const routeEl = document.getElementById('calc-route');

  if (unitEl && Array.from(unitEl.options).some((o) => o.value === item.unitName)) {
    unitEl.value = item.unitName;
  }
  if (rateEl) rateEl.value = Number(item.price) || 0;
  if (routeEl && item.route && item.route !== '-') routeEl.value = item.route;

  renderFareCalculatorResult();
  showToast(`Tarif "${item.packageName}" diterapkan ke Kalkulator Tarif.`);
};

window.useTariffInInvoice = function (tariffId) {
  const item = (appState.tariffs || []).find((t) => String(t.id) === String(tariffId));
  if (!item) return;

  navigateToRoute('create-invoice');
  resetInvoiceForm();

  const unitEl = document.getElementById('inv-unit');
  const routeEl = document.getElementById('inv-route');
  const rentalEl = document.getElementById('inv-rental-fee');
  const notesEl = document.getElementById('inv-notes');

  if (unitEl && Array.from(unitEl.options).some((o) => o.value === item.unitName)) {
    unitEl.value = item.unitName;
  }
  if (routeEl && item.route && item.route !== '-') routeEl.value = item.route;
  if (rentalEl) rentalEl.value = Number(item.price) || 0;
  if (notesEl) {
    notesEl.value = [item.packageName, item.duration, item.notes].filter(Boolean).join(' • ');
  }

  syncInvoiceLivePreview();
  evaluateInvoiceUnitConflict();
  showToast(`Tarif "${item.packageName}" diterapkan ke form Invoice.`);
};

function renderTariffTable() {
  const tbody = document.getElementById('tariff-table-tbody');
  if (!tbody) return;

  const query = (document.getElementById('tariff-search-input')?.value || '').trim().toLowerCase();
  const unitFilter = document.getElementById('tariff-filter-unit')?.value || 'all';

  const filtered = (appState.tariffs || []).filter((item) => {
    const matchUnit = unitFilter === 'all' || item.unitName === unitFilter;
    const matchQuery =
      !query ||
      (item.unitName || '').toLowerCase().includes(query) ||
      (item.packageName || '').toLowerCase().includes(query) ||
      (item.route || '').toLowerCase().includes(query) ||
      (item.duration || '').toLowerCase().includes(query);
    return matchUnit && matchQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-table-cell">Belum ada data tarif di database. Isi formulir di samping lalu klik Simpan Tarif.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const safeId = escapeJSString(item.id);
      return `
        <tr>
          <td>
            <div class="fleet-cell">
              <span class="fleet-unit">${escapeHTMLText(item.unitName)}</span>
              ${item.notes ? `<span class="fleet-route">${escapeHTMLText(item.notes)}</span>` : ''}
            </div>
          </td>
          <td><strong>${escapeHTMLText(item.packageName)}</strong></td>
          <td>${escapeHTMLText(item.duration || '-')}</td>
          <td>${escapeHTMLText(item.route || '-')}</td>
          <td class="text-right"><span class="amount-cell">${formatRupiah(item.price)}</span></td>
          <td class="text-right">
            <div class="table-actions">
              <button type="button" class="action-icon-btn" title="Pakai di Kalkulator" onclick="useTariffInCalculator('${safeId}')">
                <i data-lucide="calculator"></i>
              </button>
              <button type="button" class="action-icon-btn convert" title="Buat Invoice dari Tarif" onclick="useTariffInInvoice('${safeId}')">
                <i data-lucide="file-plus-2"></i>
              </button>
              <button type="button" class="action-icon-btn" title="Edit Tarif" onclick="editTariff('${safeId}')">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="action-icon-btn danger" title="Hapus Tarif" onclick="deleteTariff('${safeId}')">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  if (window.lucide) window.lucide.createIcons();
}

function initTariffController() {
  const form = document.getElementById('tariff-form');
  const unitSelect = document.getElementById('tariff-unit');
  const filterUnitSelect = document.getElementById('tariff-filter-unit');

  if (unitSelect && unitSelect.options.length === 0) {
    FLEET_UNITS.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u;
      opt.textContent = u;
      unitSelect.appendChild(opt);
    });
  }

  if (filterUnitSelect && filterUnitSelect.options.length <= 1) {
    FLEET_UNITS.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u;
      opt.textContent = u;
      filterUnitSelect.appendChild(opt);
    });
  }

  document.getElementById('tariff-search-input')?.addEventListener('input', renderTariffTable);
  filterUnitSelect?.addEventListener('change', renderTariffTable);
  document.getElementById('btn-tariff-reset')?.addEventListener('click', resetTariffForm);
  document.getElementById('btn-tariff-cancel-edit')?.addEventListener('click', resetTariffForm);

  if (!form || form.dataset.bound === 'true') return;
  form.dataset.bound = 'true';

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const payload = {
      unitName: document.getElementById('tariff-unit')?.value?.trim() || FLEET_UNITS[0] || '',
      packageName: document.getElementById('tariff-package')?.value?.trim() || '',
      duration: document.getElementById('tariff-duration')?.value?.trim() || '1 Hari',
      route: document.getElementById('tariff-route')?.value?.trim() || '-',
      price: Number(document.getElementById('tariff-price')?.value) || 0,
      notes: document.getElementById('tariff-notes')?.value?.trim() || ''
    };

    if (!payload.packageName || payload.price <= 0) {
      showToast('Isi nama paket tarif dan nominal harga terlebih dahulu.');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const currentEditId = editingTariffId || document.getElementById('tariff-edit-id')?.value || '';

      if (currentEditId) {
        const { data, error } = await supabaseClient
          .from('tariffs')
          .update(mapTariffToDB(payload, false))
          .eq('id', currentEditId)
          .select()
          .maybeSingle();

        if (error) {
          console.error('Gagal update tarif:', error);
          showToast(`Gagal mengubah tarif: ${error.message}`);
          return;
        }

        const updatedItem = data ? mapTariffFromDB(data) : { ...payload, id: currentEditId };
        appState.tariffs = appState.tariffs.map((t) =>
          String(t.id) === String(currentEditId) ? updatedItem : t
        );
        resetTariffForm();
        renderHeaderAndIdentity();
        renderTariffTable();
        showToast('Perubahan tarif berhasil disimpan ke Supabase.');
      } else {
        const { data, error } = await supabaseClient
          .from('tariffs')
          .insert([mapTariffToDB(payload, false)])
          .select()
          .maybeSingle();

        if (error) {
          console.error('Gagal simpan tarif:', error);
          showToast(`Gagal menyimpan tarif: ${error.message}`);
          return;
        }

        const insertedItem = data
          ? mapTariffFromDB(data)
          : { ...payload, id: 'trf-' + Date.now() };

        appState.tariffs.unshift(insertedItem);
        resetTariffForm();
        renderHeaderAndIdentity();
        renderTariffTable();
        showToast(`Tarif "${insertedItem.packageName}" berhasil disimpan ke Supabase.`);
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  renderTariffTable();
}

// ============================================================================
// 14. AUTHENTICATION & BOOTSTRAP APPLICATION
// ============================================================================
let appInitialized = false;
let authBootInProgress = false;

async function startAuthenticatedApp(sessionUser = null) {
  if (authBootInProgress) return;
  authBootInProgress = true;

  try {
    const authScreen = document.getElementById('auth-screen');
    if (authScreen) authScreen.style.display = 'none';

    await loadStateFromCloud();

    let currentUser = sessionUser;
    if (!currentUser) {
      const { data } = await supabaseClient.auth.getUser();
      currentUser = data?.user || null;
    }
    applyLoggedInAdminProfile(currentUser);

    if (!appInitialized) {
      initInvoiceForm();
      initCreatorForm();
      initMaintenanceController();
      initModalAndHistoryControls();
      initSettingsForm();
      initNavigation();
      initDashboardLiveCalendar();
      initClientAutoFill();
      initFareCalculator();
      initTariffController();
      initDispatchFeature();
      appInitialized = true;
    } else {
      populateSettingsForm();
      resetInvoiceForm();
      resetCreatorForm();
      resetTariffForm();
      setupCalendarEventDelegation();
      setupCalendarMonthNavigation();
      await refreshScheduledDates();
      initClientAutoFill();
      renderFareCalculatorResult();
      renderTariffTable();
      initDispatchFeature();
    }

    refreshAllViews();
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  } finally {
    authBootInProgress = false;
  }
}

function showLoginScreen() {
  const authScreen = document.getElementById('auth-screen');
  if (authScreen) authScreen.style.display = 'flex';
}

document.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  ensureBookingDetailPopup();
  setupCalendarEventDelegation();
  setupCalendarMonthNavigation();
  renderAllCalendars();
  setupBookingScheduleForm();

  const loginForm = document.getElementById('login-form');
  const loginErrorMsg = document.getElementById('login-error-msg');
  const loginSubmitBtn = document.getElementById('btn-login-submit');

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    if (loginErrorMsg) loginErrorMsg.style.display = 'none';
    if (loginSubmitBtn) loginSubmitBtn.disabled = true;

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (loginSubmitBtn) loginSubmitBtn.disabled = false;

    if (error) {
      if (loginErrorMsg) {
        loginErrorMsg.textContent = 'Email atau password salah. Silakan periksa kembali.';
        loginErrorMsg.style.display = 'block';
      }
      return;
    }

    loginForm.reset();
    showToast('Login berhasil! Memuat data dari database...');
    await startAuthenticatedApp(data?.user || null);
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    showLoginScreen();
    showToast('Anda telah keluar dari sistem.');
  });

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
      showLoginScreen();
    }
  });

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    await startAuthenticatedApp(session.user || null);
  } else {
    showLoginScreen();
  }
});

// ============================================================================
// 15. DAILY DISPATCH / SURAT JALAN INSTAN (1 ORDER = 1 SURAT JALAN)
// ============================================================================
function buildDispatchCode(dateStr, orderIndex = null) {
  const clean = String(dateStr || getTodayISO()).replace(/-/g, '');
  if (orderIndex !== null && orderIndex !== undefined) {
    return `VKS/SJ/${clean}-${String(orderIndex + 1).padStart(2, '0')}`;
  }
  return `VKS/SJ/${clean}`;
}

function findPaymentHintForBooking(rec) {
  const customerKey = (rec.customer || '').trim().toLowerCase();
  if (!customerKey) return 'Cek Admin';

  const unitTokens = String(rec.unit || '')
    .split(',')
    .map((u) => u.trim().toLowerCase())
    .filter(Boolean);

  const clientReceipts = (appState.receipts || []).filter((r) => {
    const rClient = (r.clientName || '').trim().toLowerCase();
    return rClient === customerKey || rClient.includes(customerKey) || customerKey.includes(rClient);
  });

  if (clientReceipts.length > 0) {
    // Prioritaskan kwitansi yang cocok tanggal sewanya & unitnya
    const scored = clientReceipts
      .map((r) => {
        let score = 0;
        const rClient = (r.clientName || '').trim().toLowerCase();
        if (rClient === customerKey) score += 10;

        const rUnit = (r.unit || '').toLowerCase();
        if (unitTokens.some((tok) => rUnit.includes(tok))) score += 5;

        const sameStart = rec.startDate && r.startDate && rec.startDate === r.startDate;
        const sameDate = rec.startDate && r.date && rec.startDate === r.date;
        if (sameStart) score += 8;
        else if (sameDate) score += 4;

        return { r, score };
      })
      .sort((a, b) => b.score - a.score);

    const matchedReceipt = scored[0].r;
    const st = getReceiptStatusMeta(matchedReceipt.status);
    return `${st.stamp} (${formatRupiah(matchedReceipt.paidAmount)} / ${formatRupiah(matchedReceipt.totalAmount)})`;
  }

  const matchedInvoice = (appState.invoices || []).find((inv) => {
    const invClient = (inv.clientName || '').trim().toLowerCase();
    return invClient === customerKey || invClient.includes(customerKey);
  });

  if (matchedInvoice) {
    const st = getInvoiceStatusMeta(matchedInvoice.status);
    return `INV: ${st.stamp} (${formatRupiah(matchedInvoice.totalAmount)})`;
  }

  return 'Cek Admin';
}

function getDispatchItemsForDate(dateStr) {
  const rawItems = schedulesByDateMap.get(dateStr) || [];
  return rawItems.map((entry, idx) => {
    const rec = typeof entry === 'string' ? { detailLabel: entry } : entry;
    const units = String(rec.unit || '')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);

    const plates = units.length > 0
      ? units.map((u) => appState.compliance?.[u]?.plate || '-').join(', ')
      : '-';

    const routeText = rec.pickup && rec.destination
      ? `${rec.pickup} → ${rec.destination}`
      : (rec.pickup || rec.destination || '-');

    const rangeText = rec.startDate && rec.endDate && rec.startDate !== rec.endDate
      ? `${formatShortDateID(rec.startDate)} – ${formatShortDateID(rec.endDate)}`
      : formatShortDateID(rec.startDate || dateStr);

    return {
      no: idx + 1,
      id: String(rec.id || idx + 1),
      docCode: buildDispatchCode(dateStr, idx),
      customer: rec.customer || `Penyewa #${idx + 1}`,
      driver: rec.driver || 'Belum ditentukan',
      unit: rec.unit || '-',
      plates,
      route: routeText,
      rangeText,
      paymentHint: findPaymentHintForBooking(rec)
    };
  });
}

function buildDispatchWhatsAppText(dateStr, orderId = '') {
  const items = getDispatchItemsForDate(dateStr);
  const selected = orderId
    ? items.find((it) => String(it.id) === String(orderId))
    : items[0];

  if (!selected) {
    return (
      `*SURAT JALAN — VIKENSA TRANS*\n` +
      `Tanggal: *${formatDateID(dateStr)}*\n` +
      `Belum ada jadwal keberangkatan.`
    );
  }

  return (
    `*SURAT JALAN — VIKENSA TRANS*\n` +
    `No. Surat Jalan: *${selected.docCode}*\n` +
    `Tanggal: *${formatDateID(dateStr)}*\n` +
    `────────────────────────\n` +
    `• *Unit:* ${selected.unit}\n` +
    `• *Plat:* ${selected.plates}\n` +
    `• *Penyewa:* ${selected.customer}\n` +
    `• *Rute:* ${selected.route}\n` +
    `• *Periode:* ${selected.rangeText}\n` +
    `• *Driver:* ${selected.driver}\n` +
    `• *Pembayaran:* ${selected.paymentHint}\n` +
    `────────────────────────\n` +
    `_Admin: ${appState.settings.signerName}_`
  );
}

function buildSingleDispatchSheetHTML(dateStr, item) {
  return `
    <div class="receipt-paper">
      <div class="receipt-top-bar"></div>
      <div class="receipt-header">
        <div class="receipt-brand">
          <img src="./assets/logo.PNG" alt="Vikensa Trans" class="receipt-logo" crossorigin="anonymous" onerror="this.style.display='none';" />
          <div>
            <h2 class="receipt-company">VIKENSA TRANS</h2>
            <p class="receipt-tagline">Surat Jalan Armada</p>
            <p class="receipt-address">${escapeHTMLText(appState.settings.companyContact)}</p>
          </div>
        </div>
        <div class="receipt-title-box">
          <span class="receipt-doc-type">SURAT JALAN</span>
          <span class="receipt-doc-no">${escapeHTMLText(item.docCode)}</span>
          <span class="receipt-doc-date">Tanggal: ${escapeHTMLText(formatDateID(dateStr))}</span>
        </div>
      </div>

      <div class="receipt-divider"></div>

      <div class="receipt-body">
        <div class="receipt-row">
          <span class="receipt-field-label">Penyewa</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val"><strong>${escapeHTMLText(item.customer)}</strong></div>
        </div>
        <div class="receipt-row">
          <span class="receipt-field-label">Unit &amp; Plat</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">
            <strong>${escapeHTMLText(item.unit)}</strong>
            <span class="receipt-sub-val">Plat: ${escapeHTMLText(item.plates)}</span>
          </div>
        </div>
        <div class="receipt-row">
          <span class="receipt-field-label">Rute</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">${escapeHTMLText(item.route)}</div>
        </div>
        <div class="receipt-row">
          <span class="receipt-field-label">Periode</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">${escapeHTMLText(item.rangeText)}</div>
        </div>
        <div class="receipt-row">
          <span class="receipt-field-label">Driver</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val">${escapeHTMLText(item.driver)}</div>
        </div>
        <div class="receipt-row">
          <span class="receipt-field-label">Status Bayar</span>
          <span class="receipt-field-sep">:</span>
          <div class="receipt-field-val"><strong>${escapeHTMLText(item.paymentHint)}</strong></div>
        </div>
      </div>

      <div class="receipt-summary-grid">
        <div class="receipt-payment-box">
          <div class="invoice-bank-box">
            <strong>Checklist Keberangkatan:</strong>
            <span>Pastikan BBM aman, kebersihan unit siap, dokumen STNK/KIR lengkap, dan konfirmasi titik jemput H-1.</span>
          </div>
        </div>
        <div class="receipt-sign-area">
          <p class="sign-date">${escapeHTMLText(appState.settings.city)}, ${escapeHTMLText(formatDateID(dateStr))}</p>
          <p class="sign-role">Disetujui Oleh,</p>
          <div class="sign-space"></div>
          <p class="sign-name">${escapeHTMLText(appState.settings.signerName)}</p>
          <p class="sign-company">Dispatcher Vikensa Trans</p>
        </div>
      </div>

      <div class="receipt-footer-bar">
        <span>Dokumen internal dispatch armada Vikensa Trans — 1 orderan 1 surat jalan.</span>
      </div>
    </div>
  `;
}

function buildDispatchSheetHTML(dateStr, orderId = '') {
  const items = getDispatchItemsForDate(dateStr);
  if (items.length === 0) {
    return `
      <div class="receipt-paper">
        <div class="receipt-top-bar"></div>
        <div class="receipt-body" style="padding:24px; text-align:center;">
          Tidak ada jadwal keberangkatan pada tanggal ${escapeHTMLText(formatDateID(dateStr))}.
        </div>
      </div>
    `;
  }

  const activeItem = (orderId && items.find((it) => String(it.id) === String(orderId))) || items[0];
  const switcherHtml = items.length > 1
    ? `
      <div class="no-print" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
        ${items.map((it) => {
          const isActive = String(it.id) === String(activeItem.id);
          const safeDate = escapeJSString(dateStr);
          const safeOrderId = escapeJSString(it.id);
          return `
            <button
              type="button"
              class="${isActive ? 'btn-primary' : 'btn-secondary'}"
              onclick="openDispatchModal('${safeDate}', '${safeOrderId}')"
            >
              Surat #${it.no}: ${escapeHTMLText(it.customer)}
            </button>
          `;
        }).join('')}
      </div>
    `
    : '';

  return switcherHtml + buildSingleDispatchSheetHTML(dateStr, activeItem);
}

window.openDispatchModal = function (dateStr = activeBookingDate, orderId = '') {
  const cleanDate = dateStr || activeBookingDate || getTodayISO();
  const items = getDispatchItemsForDate(cleanDate);
  const activeItem = (orderId && items.find((it) => String(it.id) === String(orderId))) || items[0] || null;
  const resolvedOrderId = activeItem ? String(activeItem.id) : '';

  const modal = document.getElementById('receipt-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalSub = document.getElementById('modal-receipt-subtitle');
  const modalBody = document.getElementById('modal-receipt-body');

  appState.activeModalDoc = { type: 'dispatch', id: cleanDate, orderId: resolvedOrderId };
  if (modalTitle) {
    modalTitle.textContent = activeItem
      ? `Surat Jalan — ${activeItem.customer}`
      : 'Surat Jalan / Daily Dispatch';
  }
  if (modalSub) {
    modalSub.textContent = activeItem
      ? `${activeItem.docCode} • ${formatDateID(cleanDate)}`
      : `${buildDispatchCode(cleanDate)} • ${formatDateID(cleanDate)}`;
  }
  if (modalBody) {
    modalBody.innerHTML = buildDispatchSheetHTML(cleanDate, resolvedOrderId);
    modalBody.scrollTop = 0;
  }
  if (modal) {
    modal.classList.add('active');
    modal.scrollTop = 0;
  }
};

window.copyDispatchText = async function (dateStr = activeBookingDate, orderId = '') {
  const text = buildDispatchWhatsAppText(dateStr || activeBookingDate || getTodayISO(), orderId);
  try {
    await navigator.clipboard.writeText(text);
    showToast('Teks Surat Jalan berhasil disalin ke clipboard.');
  } catch (_) {
    window.prompt('Salin teks Surat Jalan berikut:', text);
  }
};

window.sendDispatchWhatsApp = function (dateStr = activeBookingDate, orderId = '') {
  const text = buildDispatchWhatsAppText(dateStr || activeBookingDate || getTodayISO(), orderId);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

function initDispatchFeature() {
  const popupFooter = document.querySelector('#bookingDetailPopup .booking-popup-footer');
  if (popupFooter && !document.getElementById('bookingPopupDispatchBtn')) {
    const dispatchBtn = document.createElement('button');
    dispatchBtn.type = 'button';
    dispatchBtn.id = 'bookingPopupDispatchBtn';
    dispatchBtn.className = 'btn-secondary';
    dispatchBtn.textContent = 'Surat Jalan / Copy WA';
    dispatchBtn.addEventListener('click', () => {
      const targetDate = activeBookingDate || getTodayISO();
      openDispatchModal(targetDate);
    });
    popupFooter.insertBefore(dispatchBtn, popupFooter.firstChild);
  }

  const scheduleView = document.getElementById('view-schedules');
  if (scheduleView && !document.getElementById('dispatchToolbarCard')) {
    const toolbar = document.createElement('div');
    toolbar.id = 'dispatchToolbarCard';
    toolbar.style.cssText = 'display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:14px;';
    toolbar.innerHTML = `
      <button type="button" id="btn-open-dispatch-sheet" class="btn-secondary">Preview Surat Jalan</button>
      <button type="button" id="btn-copy-dispatch-wa" class="btn-secondary">Copy Teks WA Dispatch</button>
      <button type="button" id="btn-send-dispatch-wa" class="btn-primary">Kirim Dispatch ke WA</button>
    `;
    scheduleView.prepend(toolbar);

    document.getElementById('btn-open-dispatch-sheet')?.addEventListener('click', () => {
      const d = document.getElementById('bookingStartDateInput')?.value || activeBookingDate;
      openDispatchModal(d);
    });
    document.getElementById('btn-copy-dispatch-wa')?.addEventListener('click', () => {
      const d = document.getElementById('bookingStartDateInput')?.value || activeBookingDate;
      copyDispatchText(d);
    });
    document.getElementById('btn-send-dispatch-wa')?.addEventListener('click', () => {
      const d = document.getElementById('bookingStartDateInput')?.value || activeBookingDate;
      sendDispatchWhatsApp(d);
    });
  }
}