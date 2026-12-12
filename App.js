import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Share,
  useWindowDimensions,
} from 'react-native';

import { ChartsSection } from './src/components/ChartsSection';
import {
  DEFAULT_PRO_SETTINGS,
  getEffectiveStatus,
  getArticleNetMarginAmount,
  computePeriodSummary,
  computeMonthlySeries,
  computeCategoryProfits,
  sortArticles,
  exportArticlesCsv,
  formatCurrency,
} from './src/utils/accounting';

const STORAGE_KEYS = {
  transactions: 'vintcompta_transactions_v1',
  articles: 'vintcompta_articles_v1',
  settings: 'vintcompta_settings_v1',
  history: 'vintcompta_history_v1',
};

const CATEGORIES = ['Vêtements', 'Accessoires', 'Chaussures', 'Autre'];
const CONDITIONS = ['Neuf', 'Très bon état', 'Bon état', 'À retoucher'];
const OP_CATEGORIES = [
  'Emballages',
  'Abonnements',
  'Frais divers',
  'Vente annexe',
  'Autre',
];

const VINTED_THEME = {
  bg: '#f5f6f7',
  surface: '#ffffff',
  subSurface: '#f8fafc',
  border: '#e5e7eb',
  textPrimary: '#111827',
  textSecondary: '#6b7280',
  accent: '#098464',
  accentSoft: '#ecfdf5',
  accentText: '#ffffff',
};

const SAMPLE_ARTICLES = [
  {
    id: 'art-1',
    sku: 'VT-001',
    title: 'Veste cuir vintage',
    category: 'Vêtements',
    brand: 'Schott / Vintage',
    size: 'L',
    condition: 'Très bon état',
    location: 'Cintre A1',
    listingUrl: 'https://www.vinted.fr',
    targetOfferPrice: 48,
    minAcceptablePrice: 42,
    paymentStatus: 'paid',
    disputeStatus: 'none',
    notes: 'Pièce forte vendue rapidement',
    purchasePrice: 22,
    purchaseDate: '2026-10-12',
    estimatedResalePrice: 55,
    status: 'sold',
    soldPrice: 52,
    soldDate: '2026-11-04',
    platformFee: 4.5,
    shippingOrPackagingFee: 2.0,
  },
  {
    id: 'art-2',
    sku: 'VT-002',
    title: 'Sac bandoulière toile',
    category: 'Accessoires',
    brand: 'Atelier Toile',
    size: 'Unique',
    condition: 'Neuf',
    location: 'Bac B2',
    listingUrl: '',
    targetOfferPrice: 34,
    minAcceptablePrice: 30,
    paymentStatus: 'paid',
    disputeStatus: 'none',
    notes: '',
    purchasePrice: 14,
    purchaseDate: '2026-11-02',
    estimatedResalePrice: 36,
    status: 'sold',
    soldPrice: 35,
    soldDate: '2026-12-03',
    platformFee: 3.1,
    shippingOrPackagingFee: 1.5,
  },
  {
    id: 'art-3',
    sku: 'VT-003',
    title: 'Pull laine mérinos',
    category: 'Vêtements',
    brand: 'Maison Maille',
    size: 'M',
    condition: 'Très bon état',
    location: 'Cintre A2',
    listingUrl: '',
    targetOfferPrice: 39,
    minAcceptablePrice: 34,
    paymentStatus: 'pending',
    disputeStatus: 'none',
    notes: '',
    purchasePrice: 18,
    purchaseDate: '2026-11-20',
    estimatedResalePrice: 42,
    status: 'in_stock',
  },
  {
    id: 'art-4',
    sku: 'VT-004',
    title: 'Baskets running rétro',
    category: 'Chaussures',
    brand: 'Stride 90',
    size: '42',
    condition: 'Bon état',
    location: 'Étagère C1',
    listingUrl: '',
    targetOfferPrice: 44,
    minAcceptablePrice: 38,
    paymentStatus: 'pending',
    disputeStatus: 'none',
    notes: 'À relancer avec photo portée',
    purchasePrice: 25,
    purchaseDate: '2026-07-15',
    estimatedResalePrice: 48,
    status: 'dormant',
  },
  {
    id: 'art-5',
    sku: 'VT-005',
    title: 'Montre acier quartz',
    category: 'Accessoires',
    brand: 'Chrono Classic',
    size: 'Standard',
    condition: 'Très bon état',
    location: 'Coffret D1',
    listingUrl: '',
    targetOfferPrice: 33,
    minAcceptablePrice: 29,
    paymentStatus: 'paid',
    disputeStatus: 'none',
    notes: '',
    purchasePrice: 16,
    purchaseDate: '2026-09-10',
    estimatedResalePrice: 38,
    status: 'sold',
    soldPrice: 34,
    soldDate: '2026-10-22',
    platformFee: 3.0,
    shippingOrPackagingFee: 1.2,
  },
];

const EXTENDED_DEFAULT_SETTINGS = {
  ...DEFAULT_PRO_SETTINGS,
  dormantDaysThreshold: DEFAULT_PRO_SETTINGS?.dormantDaysThreshold ?? 60,
  monthlyGoal: DEFAULT_PRO_SETTINGS?.monthlyGoal ?? 300,
  defaultShippingFee: DEFAULT_PRO_SETTINGS?.defaultShippingFee ?? 2,
  defaultPlatformFeePercent:
    DEFAULT_PRO_SETTINGS?.defaultPlatformFeePercent ?? 5,
  defaultFixedFee: 0,
  csvDelimiter: ';',
  darkMode: false,
  compactView: false,
  showCharts: true,
  periodGoals: {
    month: DEFAULT_PRO_SETTINGS?.monthlyGoal ?? 300,
    quarter: (DEFAULT_PRO_SETTINGS?.monthlyGoal ?? 300) * 3,
    year: (DEFAULT_PRO_SETTINGS?.monthlyGoal ?? 300) * 12,
    all: (DEFAULT_PRO_SETTINGS?.monthlyGoal ?? 300) * 12,
  },
};

let nativeAsyncStorage = null;
try {
  // eslint-disable-next-line global-require
  const mod = require('@react-native-async-storage/async-storage');
  nativeAsyncStorage = mod?.default ?? mod;
} catch (_e) {
  nativeAsyncStorage = null;
}

function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function isValidDateStr(str) {
  if (!str || typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str.trim())) return false;
  const parsed = new Date(`${str.trim()}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

function parseDecimal(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  if (!raw || typeof raw !== 'string') return NaN;
  const cleaned = raw.replace(/\s+/g, '').replace(',', '.');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : NaN;
}

function readWebStorage(key, fallback, validator) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!validator || validator(parsed)) {
          return parsed;
        }
      }
    }
  } catch (err) {
    console.warn('Web storage read warning:', err);
  }
  return fallback;
}

async function writePersistentStorage(key, value) {
  const serialized = JSON.stringify(value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, serialized);
    }
  } catch (err) {
    console.warn('Web storage write warning:', err);
  }
  if (nativeAsyncStorage && typeof nativeAsyncStorage.setItem === 'function') {
    try {
      await nativeAsyncStorage.setItem(key, serialized);
    } catch (err) {
      console.warn('AsyncStorage write warning:', err);
    }
  }
}

async function clearPersistentStorage() {
  const keys = Object.values(STORAGE_KEYS);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const k of keys) {
        window.localStorage.removeItem(k);
      }
    }
  } catch (err) {
    console.warn('Web storage clear warning:', err);
  }
  if (nativeAsyncStorage) {
    try {
      if (typeof nativeAsyncStorage.multiRemove === 'function') {
        await nativeAsyncStorage.multiRemove(keys);
      } else if (typeof nativeAsyncStorage.removeItem === 'function') {
        for (const k of keys) {
          await nativeAsyncStorage.removeItem(k);
        }
      }
    } catch (err) {
      console.warn('AsyncStorage clear warning:', err);
    }
  }
}

function getFeesTotal(art) {
  const platform =
    typeof art?.platformFee === 'number' && !Number.isNaN(art.platformFee)
      ? art.platformFee
      : 0;
  const shipping =
    typeof art?.shippingOrPackagingFee === 'number' &&
    !Number.isNaN(art.shippingOrPackagingFee)
      ? art.shippingOrPackagingFee
      : 0;
  return platform + shipping;
}

function getDaysInStock(purchaseDate, soldDate) {
  if (!purchaseDate) return null;
  const start = new Date(`${purchaseDate}T00:00:00Z`).getTime();
  const end = soldDate
    ? new Date(`${soldDate}T00:00:00Z`).getTime()
    : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(0, Math.floor((end - start) / (1000 * 60 * 60 * 24)));
}

function getArticleRoiPercent(art, activeSettings) {
  const buy = Number(art?.purchasePrice ?? 0);
  if (buy <= 0) return null;
  const margin = Number(getArticleNetMarginAmount(art, activeSettings) ?? 0);
  return (margin / buy) * 100;
}

function buildCsvContent(
  articles,
  transactions,
  activeSettings,
  exportMode = 'all'
) {
  const threshold =
    typeof activeSettings === 'number'
      ? activeSettings
      : activeSettings?.dormantDaysThreshold ?? 60;
  const delimiter = activeSettings?.csvDelimiter === ',' ? ',' : ';';

  const escapeCsv = (val) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  if (exportMode === 'summary') {
    const soldArts = articles.filter(
      (a) => getEffectiveStatus(a, threshold) === 'sold'
    );
    const totalSales = soldArts.reduce(
      (acc, a) => acc + Number(a.soldPrice ?? 0),
      0
    );
    const totalBuy = articles.reduce(
      (acc, a) => acc + Number(a.purchasePrice ?? 0),
      0
    );
    const totalFees = articles.reduce((acc, a) => acc + getFeesTotal(a), 0);
    const totalArtProfit = articles.reduce(
      (acc, a) => acc + Number(getArticleNetMarginAmount(a, activeSettings) ?? 0),
      0
    );
    const opsIncome = (transactions || [])
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
    const opsExpense = (transactions || [])
      .filter((t) => t.type !== 'income')
      .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
    const combinedNet = totalArtProfit + (opsIncome - opsExpense);

    const summaryRows = [
      ['indicateur', 'valeur'].map(escapeCsv).join(delimiter),
      ['articles_analyses', articles.length].map(escapeCsv).join(delimiter),
      ['articles_vendus', soldArts.length].map(escapeCsv).join(delimiter),
      ['ca_ventes_brut', totalSales.toFixed(2)].map(escapeCsv).join(delimiter),
      ['cout_achats_articles', totalBuy.toFixed(2)]
        .map(escapeCsv)
        .join(delimiter),
      ['frais_totaux_articles', totalFees.toFixed(2)]
        .map(escapeCsv)
        .join(delimiter),
      ['benefice_net_articles', totalArtProfit.toFixed(2)]
        .map(escapeCsv)
        .join(delimiter),
      ['recettes_operations', opsIncome.toFixed(2)]
        .map(escapeCsv)
        .join(delimiter),
      ['depenses_operations', opsExpense.toFixed(2)]
        .map(escapeCsv)
        .join(delimiter),
      ['resultat_global_combine', combinedNet.toFixed(2)]
        .map(escapeCsv)
        .join(delimiter),
    ];
    return '\uFEFF' + summaryRows.join('\n');
  }

  const headers = [
    'type_ligne',
    'id',
    'sku',
    'titre_ou_libelle',
    'categorie_ou_sens',
    'marque',
    'taille',
    'etat',
    'emplacement',
    'statut',
    'paiement',
    'litige',
    'jours_en_stock',
    'date_achat',
    'prix_achat',
    'revente_estimee',
    'date_vente',
    'prix_vente_ou_montant',
    'frais_totaux',
    'benefice_net',
    'roi_pct',
    'lien_annonce',
    'notes',
  ];

  const articleLines =
    exportMode === 'operations'
      ? []
      : articles.map((a) => {
          const days = getDaysInStock(a.purchaseDate, a.soldDate);
          const roi = getArticleRoiPercent(a, activeSettings);
          return [
            escapeCsv('article'),
            escapeCsv(a.id),
            escapeCsv(a.sku ?? ''),
            escapeCsv(a.title),
            escapeCsv(a.category),
            escapeCsv(a.brand ?? ''),
            escapeCsv(a.size ?? ''),
            escapeCsv(a.condition ?? ''),
            escapeCsv(a.location ?? ''),
            escapeCsv(getEffectiveStatus(a, threshold)),
            escapeCsv(a.paymentStatus ?? 'paid'),
            escapeCsv(a.disputeStatus ?? 'none'),
            escapeCsv(days === null ? '' : days),
            escapeCsv(a.purchaseDate),
            escapeCsv(Number(a.purchasePrice ?? 0).toFixed(2)),
            escapeCsv(Number(a.estimatedResalePrice ?? 0).toFixed(2)),
            escapeCsv(a.soldDate ?? ''),
            escapeCsv(
              typeof a.soldPrice === 'number' ? a.soldPrice.toFixed(2) : ''
            ),
            escapeCsv(getFeesTotal(a).toFixed(2)),
            escapeCsv(
              Number(getArticleNetMarginAmount(a, activeSettings) ?? 0).toFixed(2)
            ),
            escapeCsv(roi === null ? '' : `${roi.toFixed(1)}%`),
            escapeCsv(a.listingUrl ?? ''),
            escapeCsv(a.notes ?? ''),
          ].join(delimiter);
        });

  const transactionLines =
    exportMode === 'articles'
      ? []
      : (transactions || []).map((t) => {
          const signedAmount =
            t.type === 'income'
              ? Number(t.amount ?? 0)
              : -Number(t.amount ?? 0);
          return [
            escapeCsv('operation'),
            escapeCsv(t.id),
            escapeCsv(''),
            escapeCsv(t.label),
            escapeCsv(
              `${t.type === 'income' ? 'recette' : 'depense'}${
                t.opCategory ? ` (${t.opCategory})` : ''
              }`
            ),
            escapeCsv(''),
            escapeCsv(''),
            escapeCsv(''),
            escapeCsv(''),
            escapeCsv('recorded'),
            escapeCsv('paid'),
            escapeCsv('none'),
            escapeCsv(''),
            escapeCsv(t.date ?? ''),
            escapeCsv(''),
            escapeCsv(''),
            escapeCsv(''),
            escapeCsv(Number(t.amount ?? 0).toFixed(2)),
            escapeCsv('0.00'),
            escapeCsv(signedAmount.toFixed(2)),
            escapeCsv(''),
            escapeCsv(''),
            escapeCsv(t.recurring ? 'Récurrente' : ''),
          ].join(delimiter);
        });

  return (
    '\uFEFF' + [headers.join(delimiter), ...articleLines, ...transactionLines].join('\n')
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const isWideScreen = width >= 920;

  // Navigation multi-pages : 'stock' | 'add' | 'compta' | 'io'
  const [activeTab, setActiveTab] = useState('stock');

  const [hasLoadedStorage, setHasLoadedStorage] = useState(
    () => typeof window !== 'undefined' && Boolean(window.localStorage)
  );

  const [settings, setSettings] = useState(() => {
    const saved = readWebStorage(
      STORAGE_KEYS.settings,
      EXTENDED_DEFAULT_SETTINGS,
      (v) => v && typeof v === 'object'
    );
    return {
      ...EXTENDED_DEFAULT_SETTINGS,
      ...saved,
      periodGoals: {
        ...EXTENDED_DEFAULT_SETTINGS.periodGoals,
        ...(saved?.periodGoals || {}),
      },
    };
  });

  // Démarrage vierge sans données par défaut
  const [articles, setArticles] = useState(() =>
    readWebStorage(STORAGE_KEYS.articles, [], Array.isArray)
  );
  const [transactions, setTransactions] = useState(() =>
    readWebStorage(STORAGE_KEYS.transactions, [], Array.isArray)
  );
  const [activityLog, setActivityLog] = useState(() =>
    readWebStorage(STORAGE_KEYS.history, [], Array.isArray)
  );

  // Chargement initial depuis AsyncStorage avant toute sauvegarde automatique
  useEffect(() => {
    let active = true;
    if (!nativeAsyncStorage || typeof nativeAsyncStorage.multiGet !== 'function') {
      setHasLoadedStorage(true);
      return undefined;
    }

    nativeAsyncStorage
      .multiGet([
        STORAGE_KEYS.articles,
        STORAGE_KEYS.transactions,
        STORAGE_KEYS.settings,
        STORAGE_KEYS.history,
      ])
      .then((pairs) => {
        if (!active || !Array.isArray(pairs)) return;
        const map = Object.fromEntries(pairs);

        if (map[STORAGE_KEYS.articles]) {
          try {
            const parsedArticles = JSON.parse(map[STORAGE_KEYS.articles]);
            if (Array.isArray(parsedArticles)) {
              setArticles(parsedArticles);
            }
          } catch (_e) {}
        }

        if (map[STORAGE_KEYS.transactions]) {
          try {
            const parsedTx = JSON.parse(map[STORAGE_KEYS.transactions]);
            if (Array.isArray(parsedTx)) {
              setTransactions(parsedTx);
            }
          } catch (_e) {}
        }

        if (map[STORAGE_KEYS.settings]) {
          try {
            const parsedSettings = JSON.parse(map[STORAGE_KEYS.settings]);
            if (parsedSettings && typeof parsedSettings === 'object') {
              setSettings((prev) => ({
                ...EXTENDED_DEFAULT_SETTINGS,
                ...prev,
                ...parsedSettings,
                periodGoals: {
                  ...EXTENDED_DEFAULT_SETTINGS.periodGoals,
                  ...(prev?.periodGoals || {}),
                  ...(parsedSettings?.periodGoals || {}),
                },
              }));
            }
          } catch (_e) {}
        }

        if (map[STORAGE_KEYS.history]) {
          try {
            const parsedLog = JSON.parse(map[STORAGE_KEYS.history]);
            if (Array.isArray(parsedLog)) {
              setActivityLog(parsedLog);
            }
          } catch (_e) {}
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          setHasLoadedStorage(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const recordLog = useCallback((actionText) => {
    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: actionText,
      at: new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setActivityLog((prev) => [entry, ...prev].slice(0, 20));
  }, []);

  const [period, setPeriod] = useState('month');
  const [sortBy, setSortBy] = useState('date_desc');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [useCustomRange, setUseCustomRange] = useState(false);
  const [dateFrom, setDateFrom] = useState('2026-01-01');
  const [dateTo, setDateTo] = useState(() => todayStr());
  const [dateRangeError, setDateRangeError] = useState('');

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkLocationInput, setBulkLocationInput] = useState('');
  const [bulkCategoryInput, setBulkCategoryInput] = useState('Vêtements');

  const [artSku, setArtSku] = useState('');
  const [artTitle, setArtTitle] = useState('');
  const [artCategory, setArtCategory] = useState('Vêtements');
  const [artBrand, setArtBrand] = useState('');
  const [artSize, setArtSize] = useState('');
  const [artCondition, setArtCondition] = useState('Très bon état');
  const [artLocation, setArtLocation] = useState('');
  const [artListingUrl, setArtListingUrl] = useState('');
  const [artPurchasePrice, setArtPurchasePrice] = useState('');
  const [artEstimatedPrice, setArtEstimatedPrice] = useState('');
  const [artTargetOffer, setArtTargetOffer] = useState('');
  const [artMinPrice, setArtMinPrice] = useState('');
  const [artPurchaseDate, setArtPurchaseDate] = useState(() => todayStr());
  const [artNotes, setArtNotes] = useState('');
  const [articleFormError, setArticleFormError] = useState('');
  const [lotTotalCostInput, setLotTotalCostInput] = useState('');
  const [lotCountInput, setLotCountInput] = useState('');
  const [targetMarginInput, setTargetMarginInput] = useState('15');

  const [editingArticleId, setEditingArticleId] = useState(null);
  const [editSku, setEditSku] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Vêtements');
  const [editBrand, setEditBrand] = useState('');
  const [editSize, setEditSize] = useState('');
  const [editCondition, setEditCondition] = useState('Très bon état');
  const [editLocation, setEditLocation] = useState('');
  const [editListingUrl, setEditListingUrl] = useState('');
  const [editTargetOffer, setEditTargetOffer] = useState('');
  const [editMinPrice, setEditMinPrice] = useState('');
  const [editPurchasePrice, setEditPurchasePrice] = useState('');
  const [editEstimatedPrice, setEditEstimatedPrice] = useState('');
  const [editPurchaseDate, setEditPurchaseDate] = useState('');
  const [editSoldPrice, setEditSoldPrice] = useState('');
  const [editSoldDate, setEditSoldDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');

  const [sellingArticleId, setSellingArticleId] = useState(null);
  const [soldPriceInput, setSoldPriceInput] = useState('');
  const [soldDateInput, setSoldDateInput] = useState(() => todayStr());
  const [platformFeeInput, setPlatformFeeInput] = useState('');
  const [shippingFeeInput, setShippingFeeInput] = useState('');
  const [salePaymentStatus, setSalePaymentStatus] = useState('paid');
  const [saleError, setSaleError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [undoState, setUndoState] = useState(null);

  const [showSettings, setShowSettings] = useState(true);
  const [showMonthlyReport, setShowMonthlyReport] = useState(false);
  const [jsonTransferText, setJsonTransferText] = useState('');
  const [jsonError, setJsonError] = useState('');

  const [dormantDaysInput, setDormantDaysInput] = useState(
    String(settings.dormantDaysThreshold)
  );
  const [monthlyGoalInput, setMonthlyGoalInput] = useState(
    String(settings.monthlyGoal)
  );
  const [periodGoalInput, setPeriodGoalInput] = useState(
    String(settings.periodGoals?.[period] ?? settings.monthlyGoal)
  );
  const [defaultShippingInput, setDefaultShippingInput] = useState(
    String(settings.defaultShippingFee)
  );
  const [defaultPlatformFeeInput, setDefaultPlatformFeeInput] = useState(
    String(settings.defaultPlatformFeePercent)
  );
  const [defaultFixedFeeInput, setDefaultFixedFeeInput] = useState(
    String(settings.defaultFixedFee)
  );
  const [settingsFeedback, setSettingsFeedback] = useState('');
  const [settingsError, setSettingsError] = useState('');

  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('expense');
  const [opCategory, setOpCategory] = useState('Emballages');
  const [opDate, setOpDate] = useState(() => todayStr());
  const [opRecurring, setOpRecurring] = useState(false);
  const [formError, setFormError] = useState('');

  const [exportMode, setExportMode] = useState('all');
  const [exportStatus, setExportStatus] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Sauvegarde automatique uniquement une fois le chargement initial terminé
  useEffect(() => {
    if (!hasLoadedStorage) return;
    writePersistentStorage(STORAGE_KEYS.transactions, transactions);
  }, [hasLoadedStorage, transactions]);

  useEffect(() => {
    if (!hasLoadedStorage) return;
    writePersistentStorage(STORAGE_KEYS.articles, articles);
  }, [hasLoadedStorage, articles]);

  useEffect(() => {
    if (!hasLoadedStorage) return;
    writePersistentStorage(STORAGE_KEYS.history, activityLog);
  }, [hasLoadedStorage, activityLog]);

  useEffect(() => {
    if (hasLoadedStorage) {
      writePersistentStorage(STORAGE_KEYS.settings, settings);
    }
    setDormantDaysInput(String(settings.dormantDaysThreshold));
    setMonthlyGoalInput(String(settings.monthlyGoal));
    setPeriodGoalInput(
      String(settings.periodGoals?.[period] ?? settings.monthlyGoal)
    );
    setDefaultShippingInput(String(settings.defaultShippingFee));
    setDefaultPlatformFeeInput(String(settings.defaultPlatformFeePercent));
    setDefaultFixedFeeInput(String(settings.defaultFixedFee));
  }, [hasLoadedStorage, settings, period]);

  useEffect(() => {
    if (!exportStatus) return undefined;
    const timer = setTimeout(() => {
      setExportStatus('');
    }, 5000);
    return () => clearTimeout(timer);
  }, [exportStatus]);

  useEffect(() => {
    if (!undoState) return undefined;
    const timer = setTimeout(() => {
      setUndoState(null);
    }, 8000);
    return () => clearTimeout(timer);
  }, [undoState]);

  const dateScopedArticles = useMemo(() => {
    if (!useCustomRange) return articles;
    const fromOk = isValidDateStr(dateFrom);
    const toOk = isValidDateStr(dateTo);
    if (!fromOk && !toOk) return articles;

    return articles.filter((art) => {
      const refDate =
        art.status === 'sold' && art.soldDate ? art.soldDate : art.purchaseDate;
      if (!refDate) return true;
      if (fromOk && refDate < dateFrom.trim()) return false;
      if (toOk && refDate > dateTo.trim()) return false;
      return true;
    });
  }, [articles, useCustomRange, dateFrom, dateTo]);

  const summary = useMemo(() => {
    const base = computePeriodSummary(dateScopedArticles, period, settings);
    const activeGoal = Math.max(
      0,
      Number(
        settings.periodGoals?.[period] ??
          (period === 'month'
            ? settings.monthlyGoal
            : period === 'quarter'
            ? settings.monthlyGoal * 3
            : period === 'year'
            ? settings.monthlyGoal * 12
            : settings.monthlyGoal)
      )
    );
    const progressPct =
      activeGoal > 0
        ? Math.round((Number(base.netProfit ?? 0) / activeGoal) * 100)
        : 0;
    return {
      ...base,
      activeGoal,
      goalProgressPercent: progressPct,
    };
  }, [dateScopedArticles, period, settings]);

  const comparisonStats = useMemo(() => {
    const soldArts = dateScopedArticles.filter(
      (a) => getEffectiveStatus(a, settings) === 'sold'
    );
    const totalSoldRevenue = soldArts.reduce(
      (acc, a) => acc + Number(a.soldPrice ?? 0),
      0
    );
    const avgBasket =
      soldArts.length > 0 ? totalSoldRevenue / soldArts.length : 0;

    const durations = soldArts
      .map((a) => getDaysInStock(a.purchaseDate, a.soldDate))
      .filter((d) => typeof d === 'number');
    const avgTurnoverDays =
      durations.length > 0
        ? Math.round(
            durations.reduce((acc, d) => acc + d, 0) / durations.length
          )
        : 0;

    const marginsPct = soldArts
      .map((a) => {
        const sale = Number(a.soldPrice ?? 0);
        if (sale <= 0) return null;
        return (Number(getArticleNetMarginAmount(a, settings) ?? 0) / sale) * 100;
      })
      .filter((m) => typeof m === 'number');
    const avgMarginPct =
      marginsPct.length > 0
        ? marginsPct.reduce((acc, m) => acc + m, 0) / marginsPct.length
        : 0;

    const pendingCount = dateScopedArticles.filter(
      (a) =>
        getEffectiveStatus(a, settings) === 'sold' &&
        a.paymentStatus === 'pending'
    ).length;

    const disputeCount = dateScopedArticles.filter(
      (a) => a.disputeStatus && a.disputeStatus !== 'none'
    ).length;

    const nearDormantCount = dateScopedArticles.filter((a) => {
      if (getEffectiveStatus(a, settings) !== 'in_stock') return false;
      const days = getDaysInStock(a.purchaseDate);
      if (days === null) return false;
      return days >= settings.dormantDaysThreshold * 0.75;
    }).length;

    return {
      avgBasket,
      avgTurnoverDays,
      avgMarginPct,
      pendingCount,
      disputeCount,
      nearDormantCount,
    };
  }, [dateScopedArticles, settings]);

  const monthlyBreakdown = useMemo(() => {
    const byMonth = {};
    for (const art of articles) {
      const refDate =
        art.status === 'sold' && art.soldDate ? art.soldDate : art.purchaseDate;
      const ym =
        typeof refDate === 'string' && refDate.length >= 7
          ? refDate.slice(0, 7)
          : 'Sans date';
      if (!byMonth[ym]) {
        byMonth[ym] = {
          month: ym,
          salesCa: 0,
          purchases: 0,
          fees: 0,
          netProfit: 0,
          soldCount: 0,
        };
      }
      if (art.status === 'sold') {
        byMonth[ym].salesCa += Number(art.soldPrice ?? 0);
        byMonth[ym].soldCount += 1;
      }
      byMonth[ym].purchases += Number(art.purchasePrice ?? 0);
      byMonth[ym].fees += getFeesTotal(art);
      byMonth[ym].netProfit += Number(
        getArticleNetMarginAmount(art, settings) ?? 0
      );
    }
    return Object.values(byMonth).sort((a, b) => b.month.localeCompare(a.month));
  }, [articles, settings]);

  const topCategories = useMemo(() => {
    const map = {};
    for (const art of dateScopedArticles) {
      const cat = art.category || 'Autre';
      if (!map[cat]) {
        map[cat] = { category: cat, count: 0, profit: 0, ca: 0 };
      }
      map[cat].count += 1;
      map[cat].profit += Number(getArticleNetMarginAmount(art, settings) ?? 0);
      if (art.status === 'sold') {
        map[cat].ca += Number(art.soldPrice ?? 0);
      }
    }
    return Object.values(map).sort((a, b) => b.profit - a.profit);
  }, [dateScopedArticles, settings]);

  const monthlySeries = useMemo(
    () => computeMonthlySeries(dateScopedArticles, period),
    [dateScopedArticles, period]
  );

  const categoryProfits = useMemo(
    () => computeCategoryProfits(dateScopedArticles, period),
    [dateScopedArticles, period]
  );

  const filteredAndSortedArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = dateScopedArticles.filter((art) => {
      const effStatus = getEffectiveStatus(art, settings);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'dispute'
          ? art.disputeStatus && art.disputeStatus !== 'none'
          : effStatus === statusFilter);
      const matchesCategory =
        categoryFilter === 'all' || (art.category || 'Autre') === categoryFilter;
      const matchesQuery =
        !q ||
        String(art.title ?? '').toLowerCase().includes(q) ||
        String(art.sku ?? '').toLowerCase().includes(q) ||
        String(art.brand ?? '').toLowerCase().includes(q) ||
        String(art.location ?? '').toLowerCase().includes(q) ||
        String(art.category ?? '').toLowerCase().includes(q) ||
        String(art.notes ?? '').toLowerCase().includes(q);
      return matchesStatus && matchesCategory && matchesQuery;
    });
    return sortArticles(filtered, sortBy);
  }, [
    dateScopedArticles,
    searchQuery,
    statusFilter,
    categoryFilter,
    sortBy,
    settings,
  ]);

  const { balance, totalIncome, totalExpense, recurringExpense } = useMemo(() => {
    let income = 0;
    let expense = 0;
    let recurring = 0;
    for (const item of transactions) {
      const amt = Number(item.amount ?? 0);
      if (item.type === 'income') {
        income += amt;
      } else {
        expense += amt;
        if (item.recurring) {
          recurring += amt;
        }
      }
    }
    return {
      balance: income - expense,
      totalIncome: income,
      totalExpense: expense,
      recurringExpense: recurring,
    };
  }, [transactions]);

  const combinedGlobalNet = Number(summary.netProfit ?? 0) + balance;

  const clampedGoalProgress = Math.max(
    0,
    Math.min(100, summary.goalProgressPercent ?? 0)
  );

  const liveDraftPreview = useMemo(() => {
    const buy = parseDecimal(artPurchasePrice);
    const est = parseDecimal(artEstimatedPrice || artPurchasePrice);
    if (Number.isNaN(buy) || Number.isNaN(est)) return null;
    const estFees =
      est * ((Number(settings.defaultPlatformFeePercent) || 0) / 100) +
      (Number(settings.defaultShippingFee) || 0) +
      (Number(settings.defaultFixedFee) || 0);
    const net = est - buy - estFees;
    const roi = buy > 0 ? (net / buy) * 100 : 0;
    return { net, roi, estFees };
  }, [artPurchasePrice, artEstimatedPrice, settings]);

  const simulatedSellingPrice = useMemo(() => {
    const buy = parseDecimal(artPurchasePrice);
    const desiredMargin = parseDecimal(targetMarginInput);
    if (Number.isNaN(buy) || Number.isNaN(desiredMargin)) return null;
    const feeRate = Math.min(
      0.9,
      Math.max(0, (Number(settings.defaultPlatformFeePercent) || 0) / 100)
    );
    const fixedCosts =
      buy +
      desiredMargin +
      (Number(settings.defaultShippingFee) || 0) +
      (Number(settings.defaultFixedFee) || 0);
    return fixedCosts / (1 - feeRate);
  }, [artPurchasePrice, targetMarginInput, settings]);

  const applyLotSplit = () => {
    const total = parseDecimal(lotTotalCostInput);
    const count = parseInt(lotCountInput, 10);
    if (Number.isNaN(total) || total < 0 || Number.isNaN(count) || count <= 0) {
      setArticleFormError('Saisissez un coût de lot et un nombre de pièces > 0.');
      return;
    }
    const unitCost = (total / count).toFixed(2);
    setArtPurchasePrice(unitCost);
    setArticleFormError('');
    setExportStatus(`Coût unitaire calculé : ${formatCurrency(Number(unitCost))}`);
  };

  const handleApplyDateRange = () => {
    if (dateFrom && !isValidDateStr(dateFrom)) {
      setDateRangeError('Date de début invalide (format AAAA-MM-JJ).');
      return;
    }
    if (dateTo && !isValidDateStr(dateTo)) {
      setDateRangeError('Date de fin invalide (format AAAA-MM-JJ).');
      return;
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setDateRangeError('La date de début doit être antérieure à la date de fin.');
      return;
    }
    setDateRangeError('');
    setUseCustomRange(true);
    setExportStatus('Plage de dates appliquée.');
  };

  const handleCreateArticle = () => {
    const titleTrim = artTitle.trim();
    const pPrice = parseDecimal(artPurchasePrice);
    const ePrice = parseDecimal(artEstimatedPrice || artPurchasePrice);
    const pDate = artPurchaseDate.trim() || todayStr();

    if (!titleTrim) {
      setArticleFormError("Indiquez le nom de l'article.");
      return;
    }
    if (!isValidDateStr(pDate)) {
      setArticleFormError("Date d'achat invalide (utilisez AAAA-MM-JJ).");
      return;
    }
    if (Number.isNaN(pPrice) || pPrice < 0) {
      setArticleFormError("Entrez un prix d'achat valide.");
      return;
    }
    if (Number.isNaN(ePrice) || ePrice < 0) {
      setArticleFormError('Entrez une estimation de revente valide.');
      return;
    }

    const generatedSku =
      artSku.trim() || `VT-${String(articles.length + 1).padStart(3, '0')}`;

    const created = {
      id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sku: generatedSku,
      title: titleTrim,
      category: artCategory,
      brand: artBrand.trim(),
      size: artSize.trim(),
      condition: artCondition,
      location: artLocation.trim(),
      listingUrl: artListingUrl.trim(),
      targetOfferPrice: parseDecimal(artTargetOffer),
      minAcceptablePrice: parseDecimal(artMinPrice),
      paymentStatus: 'pending',
      disputeStatus: 'none',
      notes: artNotes.trim(),
      purchasePrice: pPrice,
      purchaseDate: pDate,
      estimatedResalePrice: ePrice,
      status: 'in_stock',
    };

    setArticles((prev) => [created, ...prev]);
    setArtSku('');
    setArtTitle('');
    setArtBrand('');
    setArtSize('');
    setArtLocation('');
    setArtListingUrl('');
    setArtTargetOffer('');
    setArtMinPrice('');
    setArtPurchasePrice('');
    setArtEstimatedPrice('');
    setArtNotes('');
    setArticleFormError('');
    setActiveTab('stock');
    recordLog(`Ajout article : ${created.title} (${created.sku})`);
    setExportStatus(`Article « ${created.title} » ajouté.`);
  };

  const duplicateArticle = (art) => {
    const copy = {
      ...art,
      id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sku: `VT-${String(articles.length + 1).padStart(3, '0')}`,
      title: `${art.title} (copie)`,
      purchaseDate: todayStr(),
      status: 'in_stock',
      soldPrice: undefined,
      soldDate: undefined,
      paymentStatus: 'pending',
      disputeStatus: 'none',
    };
    setArticles((prev) => [copy, ...prev]);
    recordLog(`Duplication : ${art.title}`);
    setExportStatus(`Copie créée pour « ${art.title} ».`);
  };

  const openEditArticle = (art) => {
    setSellingArticleId(null);
    setConfirmDeleteId(null);
    setEditingArticleId(art.id);
    setEditSku(art.sku ?? '');
    setEditTitle(art.title ?? '');
    setEditCategory(CATEGORIES.includes(art.category) ? art.category : 'Autre');
    setEditBrand(art.brand ?? '');
    setEditSize(art.size ?? '');
    setEditCondition(
      CONDITIONS.includes(art.condition) ? art.condition : 'Très bon état'
    );
    setEditLocation(art.location ?? '');
    setEditListingUrl(art.listingUrl ?? '');
    setEditTargetOffer(
      typeof art.targetOfferPrice === 'number' && !Number.isNaN(art.targetOfferPrice)
        ? String(art.targetOfferPrice)
        : ''
    );
    setEditMinPrice(
      typeof art.minAcceptablePrice === 'number' && !Number.isNaN(art.minAcceptablePrice)
        ? String(art.minAcceptablePrice)
        : ''
    );
    setEditPurchasePrice(String(art.purchasePrice ?? 0));
    setEditEstimatedPrice(
      String(art.estimatedResalePrice ?? art.purchasePrice ?? 0)
    );
    setEditPurchaseDate(art.purchaseDate ?? todayStr());
    setEditSoldPrice(
      typeof art.soldPrice === 'number' && !Number.isNaN(art.soldPrice)
        ? String(art.soldPrice)
        : ''
    );
    setEditSoldDate(art.soldDate ?? '');
    setEditNotes(art.notes ?? '');
    setEditError('');
  };

  const confirmEditArticle = (articleId) => {
    const titleTrim = editTitle.trim();
    const pPrice = parseDecimal(editPurchasePrice);
    const ePrice = parseDecimal(editEstimatedPrice || editPurchasePrice);
    const pDate = editPurchaseDate.trim() || todayStr();

    if (!titleTrim) {
      setEditError("Indiquez le nom de l'article.");
      return;
    }
    if (!isValidDateStr(pDate)) {
      setEditError("Date d'achat invalide (AAAA-MM-JJ).");
      return;
    }
    if (editSoldDate.trim() && !isValidDateStr(editSoldDate.trim())) {
      setEditError('Date de vente invalide (AAAA-MM-JJ).');
      return;
    }
    if (Number.isNaN(pPrice) || pPrice < 0) {
      setEditError("Entrez un prix d'achat valide.");
      return;
    }
    if (Number.isNaN(ePrice) || ePrice < 0) {
      setEditError('Entrez une estimation de revente valide.');
      return;
    }

    const parsedSold =
      editSoldPrice.trim() !== '' ? parseDecimal(editSoldPrice) : undefined;
    if (parsedSold !== undefined && (Number.isNaN(parsedSold) || parsedSold < 0)) {
      setEditError('Prix de vente invalide.');
      return;
    }

    setArticles((prev) =>
      prev.map((a) =>
        a.id === articleId
          ? {
              ...a,
              sku: editSku.trim() || a.sku,
              title: titleTrim,
              category: editCategory,
              brand: editBrand.trim(),
              size: editSize.trim(),
              condition: editCondition,
              location: editLocation.trim(),
              listingUrl: editListingUrl.trim(),
              targetOfferPrice: parseDecimal(editTargetOffer),
              minAcceptablePrice: parseDecimal(editMinPrice),
              purchasePrice: pPrice,
              estimatedResalePrice: ePrice,
              purchaseDate: pDate,
              soldPrice: parsedSold !== undefined ? parsedSold : a.soldPrice,
              soldDate: editSoldDate.trim() ? editSoldDate.trim() : a.soldDate,
              notes: editNotes.trim(),
            }
          : a
      )
    );

    setEditingArticleId(null);
    setEditError('');
    recordLog(`Modification : ${titleTrim}`);
    setExportStatus(`Article « ${titleTrim} » mis à jour.`);
  };

  const openSellEditor = (art) => {
    setEditingArticleId(null);
    setConfirmDeleteId(null);
    const suggestedPrice =
      art.soldPrice ?? art.estimatedResalePrice ?? art.purchasePrice ?? 0;
    const defaultFeeRate =
      typeof settings?.defaultPlatformFeePercent === 'number'
        ? settings.defaultPlatformFeePercent / 100
        : 0.05;
    const suggestedPlatformFee = Number(
      (suggestedPrice * defaultFeeRate).toFixed(2)
    );
    const suggestedShipping =
      typeof art.shippingOrPackagingFee === 'number'
        ? art.shippingOrPackagingFee
        : Number(
            (settings?.defaultShippingFee ?? 2) +
              (settings?.defaultFixedFee ?? 0)
          );

    setSellingArticleId(art.id);
    setSoldPriceInput(String(suggestedPrice));
    setSoldDateInput(art.soldDate || todayStr());
    setPlatformFeeInput(
      String(
        typeof art.platformFee === 'number'
          ? art.platformFee
          : suggestedPlatformFee
      )
    );
    setShippingFeeInput(String(suggestedShipping));
    setSalePaymentStatus(art.paymentStatus || 'paid');
    setSaleError('');
  };

  const confirmArticleSale = (articleId) => {
    const finalSoldPrice = parseDecimal(soldPriceInput);
    const pFee = parseDecimal(platformFeeInput || '0');
    const sFee = parseDecimal(shippingFeeInput || '0');
    const finalSaleDate = soldDateInput.trim() || todayStr();

    if (!isValidDateStr(finalSaleDate)) {
      setSaleError('Date de vente invalide (AAAA-MM-JJ).');
      return;
    }
    if (Number.isNaN(finalSoldPrice) || finalSoldPrice <= 0) {
      setSaleError('Entrez un prix de vente positif.');
      return;
    }
    if (Number.isNaN(pFee) || pFee < 0 || Number.isNaN(sFee) || sFee < 0) {
      setSaleError('Les frais doivent être positifs ou nuls.');
      return;
    }

    let soldTitle = 'Article';
    setArticles((prev) =>
      prev.map((a) => {
        if (a.id !== articleId) return a;
        soldTitle = a.title;
        return {
          ...a,
          status: 'sold',
          soldPrice: finalSoldPrice,
          soldDate: finalSaleDate,
          platformFee: pFee,
          shippingOrPackagingFee: sFee,
          paymentStatus: salePaymentStatus,
          disputeStatus: 'none',
        };
      })
    );

    setSellingArticleId(null);
    setSaleError('');
    recordLog(`Vente : ${soldTitle} (${formatCurrency(finalSoldPrice)})`);
    setExportStatus('Vente enregistrée et bilan mis à jour.');
  };

  const reopenArticleStock = (articleId) => {
    setArticles((prev) =>
      prev.map((a) =>
        a.id === articleId
          ? {
              ...a,
              status: 'in_stock',
              soldPrice: undefined,
              soldDate: undefined,
              paymentStatus: 'pending',
              disputeStatus: 'none',
            }
          : a
      )
    );
    if (sellingArticleId === articleId) {
      setSellingArticleId(null);
    }
    recordLog('Article remis en stock');
    setExportStatus('Article remis en stock.');
  };

  const toggleDisputeStatus = (articleId) => {
    setArticles((prev) =>
      prev.map((a) => {
        if (a.id !== articleId) return a;
        const nextDispute =
          a.disputeStatus === 'return_or_dispute' ? 'none' : 'return_or_dispute';
        return {
          ...a,
          disputeStatus: nextDispute,
          status: nextDispute === 'return_or_dispute' ? 'in_stock' : a.status,
        };
      })
    );
    recordLog('Statut litige / retour mis à jour');
    setExportStatus('Statut retour/litige mis à jour.');
  };

  const togglePaymentStatus = (articleId) => {
    setArticles((prev) =>
      prev.map((a) => {
        if (a.id !== articleId) return a;
        const nextPay = a.paymentStatus === 'paid' ? 'pending' : 'paid';
        return { ...a, paymentStatus: nextPay };
      })
    );
    setExportStatus('Statut de paiement mis à jour.');
  };

  const deleteArticle = (articleId) => {
    const idx = articles.findIndex((a) => a.id === articleId);
    const target = idx >= 0 ? articles[idx] : null;
    if (!target) return;

    setArticles((prev) => prev.filter((a) => a.id !== articleId));
    setSelectedIds((prev) => prev.filter((id) => id !== articleId));
    if (sellingArticleId === articleId) setSellingArticleId(null);
    if (editingArticleId === articleId) setEditingArticleId(null);
    setConfirmDeleteId(null);
    setUndoState({ kind: 'article', article: target, index: idx });
    recordLog(`Suppression : ${target.title}`);
    setExportStatus(`« ${target.title} » supprimé.`);
  };

  const handleUndo = () => {
    if (!undoState) return;
    if (undoState.kind === 'article' && undoState.article) {
      setArticles((prev) => {
        const next = [...prev];
        const pos = Math.max(0, Math.min(next.length, undoState.index ?? 0));
        next.splice(pos, 0, undoState.article);
        return next;
      });
      recordLog(`Annulation suppression : ${undoState.article.title}`);
      setExportStatus('Suppression annulée.');
    } else if (undoState.kind === 'transaction' && undoState.transaction) {
      setTransactions((prev) => {
        const next = [...prev];
        const pos = Math.max(0, Math.min(next.length, undoState.index ?? 0));
        next.splice(pos, 0, undoState.transaction);
        return next;
      });
      recordLog(`Annulation opération : ${undoState.transaction.label}`);
      setExportStatus('Opération restaurée.');
    }
    setUndoState(null);
  };

  const toggleSelectArticle = (articleId) => {
    setSelectedIds((prev) =>
      prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [...prev, articleId]
    );
  };

  const applyBulkLocation = () => {
    if (!selectedIds.length || !bulkLocationInput.trim()) return;
    const loc = bulkLocationInput.trim();
    setArticles((prev) =>
      prev.map((a) =>
        selectedIds.includes(a.id) ? { ...a, location: loc } : a
      )
    );
    recordLog(`Emplacement « ${loc} » appliqué à ${selectedIds.length} article(s)`);
    setExportStatus(`Emplacement mis à jour sur ${selectedIds.length} article(s).`);
    setBulkLocationInput('');
  };

  const applyBulkCategory = () => {
    if (!selectedIds.length) return;
    setArticles((prev) =>
      prev.map((a) =>
        selectedIds.includes(a.id) ? { ...a, category: bulkCategoryInput } : a
      )
    );
    recordLog(
      `Catégorie « ${bulkCategoryInput} » appliquée à ${selectedIds.length} article(s)`
    );
    setExportStatus(`Catégorie mise à jour sur ${selectedIds.length} article(s).`);
  };

  const saveSettings = () => {
    const days = parseInt(dormantDaysInput, 10);
    const goal = parseDecimal(monthlyGoalInput);
    const pGoal = parseDecimal(periodGoalInput);
    const ship = parseDecimal(defaultShippingInput);
    const feePct = parseDecimal(defaultPlatformFeeInput);
    const fixedFee = parseDecimal(defaultFixedFeeInput);

    if (Number.isNaN(days) || days <= 0) {
      setSettingsError('Le seuil de stock dormant doit être > 0 jour.');
      setSettingsFeedback('');
      return;
    }
    if (
      Number.isNaN(goal) ||
      goal < 0 ||
      Number.isNaN(pGoal) ||
      pGoal < 0 ||
      Number.isNaN(ship) ||
      ship < 0 ||
      Number.isNaN(feePct) ||
      feePct < 0 ||
      Number.isNaN(fixedFee) ||
      fixedFee < 0
    ) {
      setSettingsError('Vérifiez que tous les montants et seuils sont valides.');
      setSettingsFeedback('');
      return;
    }

    const nextSettings = {
      ...settings,
      dormantDaysThreshold: days,
      monthlyGoal: goal,
      defaultShippingFee: ship,
      defaultPlatformFeePercent: feePct,
      defaultFixedFee: fixedFee,
      periodGoals: {
        ...(settings.periodGoals || {}),
        [period]: pGoal,
        month: period === 'month' ? pGoal : goal,
      },
    };

    setSettings(nextSettings);
    setSettingsError('');
    setSettingsFeedback('Paramètres enregistrés.');
    recordLog('Mise à jour des réglages');
  };

  const addTransaction = () => {
    const trimmedLabel = label.trim();
    const cleanAmount = parseDecimal(amount);
    const cleanDate = opDate.trim() || todayStr();

    if (!trimmedLabel) {
      setFormError('Ajoutez un libellé pour cette opération.');
      return;
    }
    if (!isValidDateStr(cleanDate)) {
      setFormError("Date d'opération invalide (AAAA-MM-JJ).");
      return;
    }
    if (Number.isNaN(cleanAmount) || cleanAmount <= 0) {
      setFormError('Entrez un montant positif valide (ex. 25,50).');
      return;
    }

    const newItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: trimmedLabel,
      amount: cleanAmount,
      type,
      opCategory,
      date: cleanDate,
      recurring: opRecurring,
    };

    setTransactions((prev) => [newItem, ...prev]);
    setLabel('');
    setAmount('');
    setOpRecurring(false);
    setFormError('');
    recordLog(
      `Opération ${type === 'income' ? '+' : '-'}${formatCurrency(cleanAmount)} : ${trimmedLabel}`
    );
    setExportStatus('Opération enregistrée.');
  };

  const removeTransaction = (id) => {
    const idx = transactions.findIndex((item) => item.id === id);
    const target = idx >= 0 ? transactions[idx] : null;
    if (!target) return;
    setTransactions((prev) => prev.filter((item) => item.id !== id));
    setUndoState({ kind: 'transaction', transaction: target, index: idx });
    recordLog(`Suppression opération : ${target.label}`);
    setExportStatus('Opération supprimée.');
  };

  const resetSampleArticles = () => {
    setArticles(SAMPLE_ARTICLES);
    setSelectedIds([]);
    setSellingArticleId(null);
    setEditingArticleId(null);
    setConfirmDeleteId(null);
    setActiveTab('stock');
    recordLog('Restauration des articles de démonstration');
    setExportStatus('Articles de démonstration restaurés.');
  };

  const resetAllDataToEmpty = async () => {
    await clearPersistentStorage();
    setArticles([]);
    setTransactions([]);
    setActivityLog([]);
    setSelectedIds([]);
    setSellingArticleId(null);
    setEditingArticleId(null);
    setConfirmDeleteId(null);
    setJsonTransferText('');
    setJsonError('');
    setActiveTab('stock');
    setExportStatus('Toutes les données ont été réinitialisées (stock vide).');
  };

  const clearSoldArticles = () => {
    setArticles((prev) =>
      prev.filter((a) => getEffectiveStatus(a, settings) !== 'sold')
    );
    recordLog('Nettoyage des articles vendus');
    setExportStatus('Articles vendus retirés.');
  };

  const clearAllTransactions = () => {
    setTransactions([]);
    recordLog('Suppression de toutes les opérations');
    setExportStatus('Toutes les opérations ont été effacées.');
  };

  // Export JSON sans afficher le bloc de code brut à l'écran
  const handleExportJsonSnapshot = async () => {
    const payload = {
      app: 'Vintcompta',
      version: 'v3-pro',
      exportedAt: new Date().toISOString(),
      articles,
      transactions,
      settings,
    };
    const serialized = JSON.stringify(payload, null, 2);
    setJsonError('');

    const filename = `vintcompta-backup-${todayStr()}.json`;
    if (typeof document !== 'undefined') {
      const blob = new Blob([serialized], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else if (typeof Share?.share === 'function') {
      try {
        await Share.share({
          title: filename,
          message: serialized,
        });
      } catch (_e) {}
    }
    recordLog('Sauvegarde JSON exportée');
    setExportStatus('Sauvegarde JSON exportée.');
  };

  const handleImportJsonSnapshot = () => {
    try {
      const parsed = JSON.parse(jsonTransferText);
      if (!parsed || typeof parsed !== 'object') {
        setJsonError('Format JSON invalide.');
        return;
      }
      if (!Array.isArray(parsed.articles) || !Array.isArray(parsed.transactions)) {
        setJsonError(
          'Le JSON doit contenir les tableaux "articles" et "transactions".'
        );
        return;
      }
      setArticles(parsed.articles);
      setTransactions(parsed.transactions);
      if (parsed.settings && typeof parsed.settings === 'object') {
        setSettings((prev) => ({ ...prev, ...parsed.settings }));
      }
      setJsonTransferText('');
      setJsonError('');
      recordLog(
        `Restauration JSON (${parsed.articles.length} articles, ${parsed.transactions.length} opérations)`
      );
      setExportStatus('Données JSON restaurées avec succès.');
    } catch (_err) {
      setJsonError('Impossible de lire le JSON : vérifiez la syntaxe.');
    }
  };

  const triggerWebDownload = (csvContent, filename = 'vita-pro-export.csv') => {
    if (typeof document === 'undefined') {
      return false;
    }
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  };

  const handleExportCsv = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportStatus('');

    const listToExport =
      filteredAndSortedArticles.length > 0
        ? filteredAndSortedArticles
        : articles;
    const filename = `vita-pro-${exportMode}-${todayStr()}.csv`;
    const csvContent = buildCsvContent(
      listToExport,
      transactions,
      settings,
      exportMode
    );

    if (typeof document !== 'undefined') {
      try {
        const downloaded = triggerWebDownload(csvContent, filename);
        if (downloaded) {
          recordLog(`Export CSV (${exportMode})`);
          setExportStatus(`Export CSV effectué (${filename}).`);
          setIsExporting(false);
          return;
        }
      } catch (webError) {
        console.warn('Web CSV download error, trying native share:', webError);
      }
    }

    try {
      if (exportMode === 'articles' && typeof exportArticlesCsv === 'function') {
        await exportArticlesCsv(listToExport, settings);
      } else if (typeof Share?.share === 'function') {
        await Share.share({
          title: filename,
          message: csvContent,
        });
      }
      recordLog(`Partage / export CSV (${exportMode})`);
      setExportStatus(`Export CSV prêt (${filename}).`);
    } catch (error) {
      console.warn('CSV export failed:', error);
      setExportStatus("Impossible d'exporter le CSV dans cet environnement.");
    } finally {
      setIsExporting(false);
    }
  };

  const isDark = Boolean(settings.darkMode);
  const palette = {
    bg: isDark ? '#0b1120' : VINTED_THEME.bg,
    card: isDark ? '#111827' : VINTED_THEME.surface,
    subCard: isDark ? '#1e293b' : VINTED_THEME.subSurface,
    text: isDark ? '#f8fafc' : VINTED_THEME.textPrimary,
    muted: isDark ? '#94a3b8' : VINTED_THEME.textSecondary,
    border: isDark ? '#334155' : VINTED_THEME.border,
    chipIdle: isDark ? '#1e293b' : '#eef0f2',
    chipIdleText: isDark ? '#e2e8f0' : VINTED_THEME.textPrimary,
  };

  const renderArticleCard = (art) => {
    const status = getEffectiveStatus(art, settings);
    const netMargin = getArticleNetMarginAmount(art, settings);
    const roi = getArticleRoiPercent(art, settings);
    const days = getDaysInStock(art.purchaseDate, art.soldDate);
    const isNearDormant =
      status === 'in_stock' &&
      typeof days === 'number' &&
      days >= settings.dormantDaysThreshold * 0.75;
    const displayPrice =
      art.soldPrice ?? art.estimatedResalePrice ?? art.purchasePrice;
    const isSellingThis = sellingArticleId === art.id;
    const isEditingThis = editingArticleId === art.id;
    const isConfirmingDel = confirmDeleteId === art.id;
    const isChecked = selectedIds.includes(art.id);

    return (
      <View
        key={art.id}
        style={[
          styles.articleCard,
          {
            backgroundColor: palette.card,
            borderColor: isChecked ? VINTED_THEME.accent : palette.border,
            padding: settings.compactView ? 10 : 14,
          },
        ]}
      >
        <View style={styles.itemRowInner}>
          <TouchableOpacity
            onPress={() => toggleSelectArticle(art.id)}
            style={[
              styles.checkBox,
              { borderColor: palette.border },
              isChecked && styles.checkBoxActive,
            ]}
          >
            <Text
              style={[
                styles.checkBoxText,
                { color: isChecked ? '#ffffff' : palette.muted },
              ]}
            >
              {isChecked ? '✓' : ''}
            </Text>
          </TouchableOpacity>

          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={[styles.itemLabel, { color: palette.text }]}>
              {art.sku ? `[${art.sku}] ` : ''}
              {art.title}
            </Text>
            <Text style={[styles.articleMeta, { color: palette.muted }]}>
              {art.category} • {art.purchaseDate} • {status}
              {days !== null ? ` • ${days} j` : ''}
              {art.location ? ` • ${art.location}` : ''}
            </Text>

            {!settings.compactView ? (
              <>
                {art.brand || art.size || art.condition ? (
                  <Text style={[styles.articleMeta, { color: palette.muted }]}>
                    {[art.brand, art.size, art.condition]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                ) : null}

                {isNearDormant ? (
                  <Text style={styles.warnBadge}>
                    Approche du seuil dormant ({settings.dormantDaysThreshold} j)
                  </Text>
                ) : null}

                {art.disputeStatus === 'return_or_dispute' ? (
                  <Text style={styles.errorText}>Retour / Litige signalé</Text>
                ) : null}

                {art.notes ? (
                  <Text style={[styles.articleNote, { color: palette.muted }]}>
                    {art.notes}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.itemAmount, { color: palette.text }]}>
              {formatCurrency(displayPrice)}
            </Text>
            <Text
              style={[
                styles.marginText,
                { color: netMargin >= 0 ? VINTED_THEME.accent : '#dc2626' },
              ]}
            >
              Marge : {formatCurrency(netMargin)}
            </Text>
            {roi !== null ? (
              <Text style={[styles.articleMeta, { color: palette.muted }]}>
                ROI : {roi.toFixed(0)}%
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.articleActionsRow}>
          {status !== 'sold' ? (
            <TouchableOpacity
              onPress={() => openSellEditor(art)}
              style={styles.actionPillGreen}
            >
              <Text style={styles.actionPillGreenText}>Marquer vendu</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                onPress={() => reopenArticleStock(art.id)}
                style={[
                  styles.actionPillNeutral,
                  { backgroundColor: palette.chipIdle },
                ]}
              >
                <Text
                  style={[
                    styles.actionPillNeutralText,
                    { color: palette.chipIdleText },
                  ]}
                >
                  Remettre en stock
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => togglePaymentStatus(art.id)}
                style={[
                  styles.actionPillNeutral,
                  { backgroundColor: palette.chipIdle },
                ]}
              >
                <Text
                  style={[
                    styles.actionPillNeutralText,
                    { color: palette.chipIdleText },
                  ]}
                >
                  {art.paymentStatus === 'pending'
                    ? 'Marquer encaissé'
                    : 'Paiement attente'}
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            onPress={() => openEditArticle(art)}
            style={[
              styles.actionPillNeutral,
              { backgroundColor: palette.chipIdle },
            ]}
          >
            <Text
              style={[
                styles.actionPillNeutralText,
                { color: palette.chipIdleText },
              ]}
            >
              Modifier
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => duplicateArticle(art)}
            style={[
              styles.actionPillNeutral,
              { backgroundColor: palette.chipIdle },
            ]}
          >
            <Text
              style={[
                styles.actionPillNeutralText,
                { color: palette.chipIdleText },
              ]}
            >
              Dupliquer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => toggleDisputeStatus(art.id)}
            style={[
              styles.actionPillNeutral,
              { backgroundColor: palette.chipIdle },
            ]}
          >
            <Text
              style={[
                styles.actionPillNeutralText,
                { color: palette.chipIdleText },
              ]}
            >
              {art.disputeStatus === 'return_or_dispute'
                ? 'Lever litige'
                : 'Litige/Retour'}
            </Text>
          </TouchableOpacity>

          {!isConfirmingDel ? (
            <TouchableOpacity
              onPress={() => setConfirmDeleteId(art.id)}
              style={styles.actionPillRed}
            >
              <Text style={styles.actionPillRedText}>Supprimer</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => deleteArticle(art.id)}
              style={styles.actionPillDangerSolid}
            >
              <Text style={styles.actionPillDangerSolidText}>
                Confirmer suppr.
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {isEditingThis ? (
          <View style={[styles.sellBox, { borderTopColor: palette.border }]}>
            <Text style={[styles.sellBoxTitle, { color: palette.text }]}>
              Modifier l'article
            </Text>
            <View style={styles.twoColRow}>
              <TextInput
                style={[
                  styles.smallInput,
                  {
                    flex: 1,
                    backgroundColor: palette.subCard,
                    color: palette.text,
                    borderColor: palette.border,
                  },
                ]}
                placeholder="SKU"
                placeholderTextColor={palette.muted}
                value={editSku}
                onChangeText={setEditSku}
              />
              <TextInput
                style={[
                  styles.smallInput,
                  {
                    flex: 2,
                    backgroundColor: palette.subCard,
                    color: palette.text,
                    borderColor: palette.border,
                  },
                ]}
                placeholder="Titre"
                placeholderTextColor={palette.muted}
                value={editTitle}
                onChangeText={setEditTitle}
              />
            </View>

            <View style={styles.categoryRow}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setEditCategory(cat)}
                  style={[
                    styles.miniChip,
                    editCategory === cat
                      ? styles.miniChipActive
                      : { backgroundColor: palette.chipIdle },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      editCategory === cat
                        ? styles.miniChipTextActive
                        : { color: palette.chipIdleText },
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.twoColRow}>
              <TextInput
                style={[
                  styles.smallInput,
                  {
                    flex: 1,
                    backgroundColor: palette.subCard,
                    color: palette.text,
                    borderColor: palette.border,
                  },
                ]}
                placeholder="Marque"
                placeholderTextColor={palette.muted}
                value={editBrand}
                onChangeText={setEditBrand}
              />
              <TextInput
                style={[
                  styles.smallInput,
                  {
                    flex: 1,
                    backgroundColor: palette.subCard,
                    color: palette.text,
                    borderColor: palette.border,
                  },
                ]}
                placeholder="Taille"
                placeholderTextColor={palette.muted}
                value={editSize}
                onChangeText={setEditSize}
              />
              <TextInput
                style={[
                  styles.smallInput,
                  {
                    flex: 1,
                    backgroundColor: palette.subCard,
                    color: palette.text,
                    borderColor: palette.border,
                  },
                ]}
                placeholder="Emplacement"
                placeholderTextColor={palette.muted}
                value={editLocation}
                onChangeText={setEditLocation}
              />
            </View>

            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Achat (€)
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  value={editPurchasePrice}
                  onChangeText={setEditPurchasePrice}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Revente est. (€)
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  value={editEstimatedPrice}
                  onChangeText={setEditEstimatedPrice}
                />
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Prix vente (€)
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  value={editSoldPrice}
                  onChangeText={setEditSoldPrice}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Date vente
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  placeholder="AAAA-MM-JJ"
                  placeholderTextColor={palette.muted}
                  value={editSoldDate}
                  onChangeText={setEditSoldDate}
                />
              </View>
            </View>

            <Text style={[styles.fieldLabel, { color: palette.muted }]}>
              Date d'achat
            </Text>
            <TextInput
              style={[
                styles.smallInput,
                {
                  backgroundColor: palette.subCard,
                  color: palette.text,
                  borderColor: palette.border,
                },
              ]}
              value={editPurchaseDate}
              onChangeText={setEditPurchaseDate}
            />

            <Text style={[styles.fieldLabel, { color: palette.muted }]}>
              Notes
            </Text>
            <TextInput
              style={[
                styles.smallInput,
                {
                  backgroundColor: palette.subCard,
                  color: palette.text,
                  borderColor: palette.border,
                },
              ]}
              value={editNotes}
              onChangeText={setEditNotes}
            />

            {editError ? <Text style={styles.errorText}>{editError}</Text> : null}

            <View style={styles.twoColRow}>
              <TouchableOpacity
                onPress={() => confirmEditArticle(art.id)}
                style={[styles.miniSaveBtn, { flex: 1 }]}
              >
                <Text style={styles.miniSaveBtnText}>Enregistrer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setEditingArticleId(null)}
                style={[
                  styles.miniCancelBtn,
                  { flex: 1, backgroundColor: palette.chipIdle },
                ]}
              >
                <Text
                  style={[
                    styles.miniCancelBtnText,
                    { color: palette.chipIdleText },
                  ]}
                >
                  Annuler
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {isSellingThis ? (
          <View style={[styles.sellBox, { borderTopColor: palette.border }]}>
            <Text style={[styles.sellBoxTitle, { color: palette.text }]}>
              Valider la vente
            </Text>
            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Prix vente (€)
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  value={soldPriceInput}
                  onChangeText={setSoldPriceInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Frais vente (€)
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  value={platformFeeInput}
                  onChangeText={setPlatformFeeInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Frais port (€)
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  value={shippingFeeInput}
                  onChangeText={setShippingFeeInput}
                />
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Date vente
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  value={soldDateInput}
                  onChangeText={setSoldDateInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Paiement
                </Text>
                <View style={styles.twoColRow}>
                  <TouchableOpacity
                    onPress={() => setSalePaymentStatus('paid')}
                    style={[
                      styles.miniChip,
                      salePaymentStatus === 'paid'
                        ? styles.miniChipActive
                        : { backgroundColor: palette.chipIdle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        salePaymentStatus === 'paid'
                          ? styles.miniChipTextActive
                          : { color: palette.chipIdleText },
                      ]}
                    >
                      Encaissé
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setSalePaymentStatus('pending')}
                    style={[
                      styles.miniChip,
                      salePaymentStatus === 'pending'
                        ? styles.miniChipActive
                        : { backgroundColor: palette.chipIdle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        salePaymentStatus === 'pending'
                          ? styles.miniChipTextActive
                          : { color: palette.chipIdleText },
                      ]}
                    >
                      Attente
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {saleError ? <Text style={styles.errorText}>{saleError}</Text> : null}
            <View style={styles.twoColRow}>
              <TouchableOpacity
                onPress={() => confirmArticleSale(art.id)}
                style={[styles.miniSaveBtn, { flex: 1 }]}
              >
                <Text style={styles.miniSaveBtnText}>Confirmer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSellingArticleId(null)}
                style={[
                  styles.miniCancelBtn,
                  { flex: 1, backgroundColor: palette.chipIdle },
                ]}
              >
                <Text
                  style={[
                    styles.miniCancelBtnText,
                    { color: palette.chipIdleText },
                  ]}
                >
                  Annuler
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* En-tête supérieur dégagé de la barre d'état */}
        <View
          style={[
            styles.topHeader,
            { backgroundColor: palette.card, borderBottomColor: palette.border },
          ]}
        >
          <View>
            <Text style={[styles.title, { color: palette.text }]}>
              Vintcompta
            </Text>
            <Text style={[styles.storageHint, { color: palette.muted }]}>
              {articles.length} article(s) • {transactions.length} opération(s)
            </Text>
          </View>

          <View style={styles.headerActions}>
            <View
              style={[styles.versionBadge, { backgroundColor: palette.chipIdle }]}
            >
              <Text style={[styles.versionText, { color: palette.muted }]}>
                v3-pro
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                setSettings((prev) => ({ ...prev, darkMode: !prev.darkMode }))
              }
              style={[styles.ghostButton, { backgroundColor: palette.chipIdle }]}
            >
              <Text
                style={[styles.ghostButtonText, { color: palette.chipIdleText }]}
              >
                {isDark ? 'Clair' : 'Sombre'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {undoState ? (
            <View style={styles.undoBanner}>
              <Text style={styles.undoText}>
                Élément supprimé — vous pouvez restaurer l'action.
              </Text>
              <TouchableOpacity onPress={handleUndo} style={styles.undoBtn}>
                <Text style={styles.undoBtnText}>Annuler</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {exportStatus ? (
            <View
              style={[
                styles.statusBanner,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.statusFeedback, { color: palette.text }]}>
                {exportStatus}
              </Text>
            </View>
          ) : null}

          {/* PAGE 1 : STOCK */}
          {activeTab === 'stock' ? (
            articles.length === 0 ? (
              <View style={styles.emptyStateScreen}>
                <Text style={[styles.emptyStateTitle, { color: palette.text }]}>
                  Aucun article en stock
                </Text>
                <Text
                  style={[styles.emptyStateSubtitle, { color: palette.muted }]}
                >
                  Ajoutez votre premier vêtement ou article pour commencer
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setArticleFormError('');
                    setActiveTab('add');
                  }}
                  style={styles.emptyPrimaryButton}
                >
                  <Text style={styles.emptyPrimaryButtonText}>
                    + Ajouter un article
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>
                    Articles ({filteredAndSortedArticles.length}/{articles.length})
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setArticleFormError('');
                      setActiveTab('add');
                    }}
                    style={styles.addArticleBtn}
                  >
                    <Text style={styles.addArticleBtnText}>+ Ajouter</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.card,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  placeholder="Rechercher titre, SKU, marque, emplacement, catégorie ou note..."
                  placeholderTextColor={palette.muted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />

                <View style={styles.sortRow}>
                  {[
                    { key: 'all', label: 'Tous' },
                    { key: 'in_stock', label: 'En stock' },
                    { key: 'dormant', label: 'Dormant' },
                    { key: 'sold', label: 'Vendus' },
                    { key: 'dispute', label: 'Litiges' },
                  ].map((st) => {
                    const active = statusFilter === st.key;
                    return (
                      <TouchableOpacity
                        key={st.key}
                        onPress={() => setStatusFilter(st.key)}
                        style={[
                          styles.miniChip,
                          active
                            ? styles.periodChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active
                              ? styles.periodChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {st.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.sortRow}>
                  {['all', ...CATEGORIES].map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setCategoryFilter(cat)}
                        style={[
                          styles.miniChip,
                          active
                            ? styles.periodChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active
                              ? styles.periodChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {cat === 'all' ? 'Toutes cat.' : cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.sortRow}>
                  {[
                    { key: 'date_desc', label: 'Date récente' },
                    { key: 'price_desc', label: 'Prix ↓' },
                    { key: 'margin_pct_desc', label: 'Marge % ↓' },
                  ].map((opt) => {
                    const active = sortBy === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => setSortBy(opt.key)}
                        style={[
                          styles.sortChip,
                          active
                            ? styles.sortChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sortChipText,
                            active
                              ? styles.sortChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {selectedIds.length > 0 ? (
                  <View
                    style={[
                      styles.panelCard,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.panelTitle, { color: palette.text }]}>
                      Sélection : {selectedIds.length} article(s)
                    </Text>
                    <View style={styles.twoColRow}>
                      <TextInput
                        style={[
                          styles.smallInput,
                          {
                            flex: 1,
                            backgroundColor: palette.subCard,
                            color: palette.text,
                            borderColor: palette.border,
                          },
                        ]}
                        placeholder="Nouvel emplacement"
                        placeholderTextColor={palette.muted}
                        value={bulkLocationInput}
                        onChangeText={setBulkLocationInput}
                      />
                      <TouchableOpacity
                        onPress={applyBulkLocation}
                        style={styles.miniSaveBtn}
                      >
                        <Text style={styles.miniSaveBtnText}>Placer</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.categoryRow}>
                      {CATEGORIES.map((cat) => (
                        <TouchableOpacity
                          key={cat}
                          onPress={() => setBulkCategoryInput(cat)}
                          style={[
                            styles.miniChip,
                            bulkCategoryInput === cat
                              ? styles.miniChipActive
                              : { backgroundColor: palette.chipIdle },
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              bulkCategoryInput === cat
                                ? styles.miniChipTextActive
                                : { color: palette.chipIdleText },
                            ]}
                          >
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity
                        onPress={applyBulkCategory}
                        style={styles.miniSaveBtn}
                      >
                        <Text style={styles.miniSaveBtnText}>Appliquer cat.</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                {filteredAndSortedArticles.length === 0 ? (
                  <Text style={[styles.emptyText, { color: palette.muted }]}>
                    Aucun article ne correspond aux filtres.
                  </Text>
                ) : (
                  filteredAndSortedArticles.map(renderArticleCard)
                )}
              </View>
            )
          ) : null}

          {/* PAGE 2 : AJOUTER (Article + Opérations) */}
          {activeTab === 'add' ? (
            <View>
              <View
                style={[
                  styles.panelCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.panelTitle, { color: palette.text }]}>
                  Ajouter un article
                </Text>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Réf. / SKU
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="VT-010"
                      placeholderTextColor={palette.muted}
                      value={artSku}
                      onChangeText={setArtSku}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Titre *
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="Ex. Jean Levi's 501"
                      placeholderTextColor={palette.muted}
                      value={artTitle}
                      onChangeText={setArtTitle}
                    />
                  </View>
                </View>

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  Catégorie
                </Text>
                <View style={styles.categoryRow}>
                  {CATEGORIES.map((cat) => {
                    const active = artCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setArtCategory(cat)}
                        style={[
                          styles.miniChip,
                          active
                            ? styles.miniChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active
                              ? styles.miniChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                  État
                </Text>
                <View style={styles.categoryRow}>
                  {CONDITIONS.map((cond) => {
                    const active = artCondition === cond;
                    return (
                      <TouchableOpacity
                        key={cond}
                        onPress={() => setArtCondition(cond)}
                        style={[
                          styles.miniChip,
                          active
                            ? styles.miniChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active
                              ? styles.miniChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {cond}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Marque
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="Marque"
                      placeholderTextColor={palette.muted}
                      value={artBrand}
                      onChangeText={setArtBrand}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Taille
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="M / 40"
                      placeholderTextColor={palette.muted}
                      value={artSize}
                      onChangeText={setArtSize}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Emplacement
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="Bac A1"
                      placeholderTextColor={palette.muted}
                      value={artLocation}
                      onChangeText={setArtLocation}
                    />
                  </View>
                </View>

                <View
                  style={[styles.sellBox, { borderTopColor: palette.border }]}
                >
                  <Text style={[styles.sellBoxTitle, { color: palette.text }]}>
                    Répartition d'achat en lot (optionnel)
                  </Text>
                  <View style={styles.twoColRow}>
                    <TextInput
                      style={[
                        styles.smallInput,
                        {
                          flex: 1,
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="Coût lot (€)"
                      placeholderTextColor={palette.muted}
                      keyboardType="decimal-pad"
                      value={lotTotalCostInput}
                      onChangeText={setLotTotalCostInput}
                    />
                    <TextInput
                      style={[
                        styles.smallInput,
                        {
                          flex: 1,
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="Nb pièces"
                      placeholderTextColor={palette.muted}
                      keyboardType="number-pad"
                      value={lotCountInput}
                      onChangeText={setLotCountInput}
                    />
                    <TouchableOpacity
                      onPress={applyLotSplit}
                      style={styles.miniSaveBtn}
                    >
                      <Text style={styles.miniSaveBtnText}>Répartir</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Achat (€) *
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="15,00"
                      placeholderTextColor={palette.muted}
                      keyboardType="decimal-pad"
                      value={artPurchasePrice}
                      onChangeText={setArtPurchasePrice}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Revente estimée (€)
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="38,00"
                      placeholderTextColor={palette.muted}
                      keyboardType="decimal-pad"
                      value={artEstimatedPrice}
                      onChangeText={setArtEstimatedPrice}
                    />
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Offre visée (€)
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="35,00"
                      placeholderTextColor={palette.muted}
                      keyboardType="decimal-pad"
                      value={artTargetOffer}
                      onChangeText={setArtTargetOffer}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Prix plancher (€)
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      placeholder="30,00"
                      placeholderTextColor={palette.muted}
                      keyboardType="decimal-pad"
                      value={artMinPrice}
                      onChangeText={setArtMinPrice}
                    />
                  </View>
                </View>

                {liveDraftPreview ? (
                  <Text
                    style={[
                      styles.articleMeta,
                      { color: palette.muted, marginBottom: 8 },
                    ]}
                  >
                    Marge estimée :{' '}
                    <Text
                      style={{
                        color:
                          liveDraftPreview.net >= 0
                            ? VINTED_THEME.accent
                            : '#dc2626',
                        fontWeight: '700',
                      }}
                    >
                      {formatCurrency(liveDraftPreview.net)} (ROI{' '}
                      {liveDraftPreview.roi.toFixed(1)}%)
                    </Text>
                    {simulatedSellingPrice !== null
                      ? ` • Prix conseillé pour +${
                          targetMarginInput || 0
                        } € : ${formatCurrency(simulatedSellingPrice)}`
                      : ''}
                  </Text>
                ) : null}

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Marge cible simulateur (€)
                    </Text>
                    <TextInput
                      style={[
                        styles.smallInput,
                        {
                          backgroundColor: palette.subCard,
                          color: palette.text,
                          borderColor: palette.border,
                        },
                      ]}
                      keyboardType="decimal-pad"
                      value={targetMarginInput}
                      onChangeText={setTargetMarginInput}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                      Date d'achat (AAAA-MM-JJ)
                    </Text>
                    <View style={styles.twoColRow}>
                      <TextInput
                        style={[
                          styles.smallInput,
                          {
                            flex: 1,
                            backgroundColor: palette.subCard,
                            color: palette.text,
                            borderColor: palette.border,
                          },
                        ]}
                        value={artPurchaseDate}
                        onChangeText={setArtPurchaseDate}
                      />
                      <TouchableOpacity
                        onPress={() => setArtPurchaseDate(todayStr(0))}
                        style={[
                          styles.dateQuickBtn,
                          { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dateQuickBtnText,
                            { color: palette.chipIdleText },
                          ]}
                        >
                          Auj.
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setArtPurchaseDate(todayStr(-1))}
                        style={[
                          styles.dateQuickBtn,
                          { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dateQuickBtnText,
                            { color: palette.chipIdleText },
                          ]}
                        >
                          Hier
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  placeholder="Lien d'annonce (optionnel)"
                  placeholderTextColor={palette.muted}
                  value={artListingUrl}
                  onChangeText={setArtListingUrl}
                />

                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  placeholder="Notes (optionnel)"
                  placeholderTextColor={palette.muted}
                  value={artNotes}
                  onChangeText={setArtNotes}
                />

                {articleFormError ? (
                  <Text style={styles.errorText}>{articleFormError}</Text>
                ) : null}

                <TouchableOpacity
                  onPress={handleCreateArticle}
                  style={styles.addButton}
                >
                  <Text style={styles.addButtonText}>Enregistrer l'article</Text>
                </TouchableOpacity>
              </View>

              <View
                style={[
                  styles.panelCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.panelTitle, { color: palette.text }]}>
                  Nouvelle opération (Dépense / Recette)
                </Text>

                <View style={styles.typeRow}>
                  <TouchableOpacity
                    style={[
                      styles.typeButton,
                      { backgroundColor: palette.chipIdle },
                      type === 'expense' && styles.typeButtonActiveExpense,
                    ]}
                    onPress={() => {
                      setType('expense');
                      setFormError('');
                    }}
                  >
                    <Text style={[styles.typeText, { color: palette.text }]}>
                      Dépense (-)
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.typeButton,
                      { backgroundColor: palette.chipIdle },
                      type === 'income' && styles.typeButtonActiveIncome,
                    ]}
                    onPress={() => {
                      setType('income');
                      setFormError('');
                    }}
                  >
                    <Text style={[styles.typeText, { color: palette.text }]}>
                      Recette (+)
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.categoryRow}>
                  {OP_CATEGORIES.map((cat) => {
                    const active = opCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setOpCategory(cat)}
                        style={[
                          styles.miniChip,
                          active
                            ? styles.miniChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active
                              ? styles.miniChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    onPress={() => setOpRecurring((v) => !v)}
                    style={[
                      styles.miniChip,
                      opRecurring
                        ? styles.periodChipActive
                        : { backgroundColor: palette.chipIdle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        opRecurring
                          ? styles.periodChipTextActive
                          : { color: palette.chipIdleText },
                      ]}
                    >
                      {opRecurring ? 'Récurrente ON' : 'Récurrente'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                  placeholder="Libellé (ex. Papier bulle, Abonnement)"
                  placeholderTextColor={palette.muted}
                  value={label}
                  onChangeText={(text) => {
                    setLabel(text);
                    if (formError) setFormError('');
                  }}
                />

                <View style={styles.twoColRow}>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        backgroundColor: palette.subCard,
                        color: palette.text,
                        borderColor: palette.border,
                      },
                    ]}
                    placeholder="Montant (ex. 25,50)"
                    placeholderTextColor={palette.muted}
                    keyboardType="decimal-pad"
                    value={amount}
                    onChangeText={(text) => {
                      setAmount(text);
                      if (formError) setFormError('');
                    }}
                  />
                  <TextInput
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        backgroundColor: palette.subCard,
                        color: palette.text,
                        borderColor: palette.border,
                      },
                    ]}
                    placeholder="AAAA-MM-JJ"
                    placeholderTextColor={palette.muted}
                    value={opDate}
                    onChangeText={setOpDate}
                  />
                </View>

                {formError ? (
                  <Text style={styles.errorText}>{formError}</Text>
                ) : null}

                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={addTransaction}
                >
                  <Text style={styles.secondaryButtonText}>
                    Ajouter l'opération
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* PAGE 3 : COMPTA */}
          {activeTab === 'compta' ? (
            <View>
              <View style={styles.periodRow}>
                {[
                  { key: 'month', label: 'Mois' },
                  { key: 'quarter', label: 'Trimestre' },
                  { key: 'year', label: 'Année' },
                  { key: 'all', label: 'Tout' },
                ].map((item) => {
                  const active = !useCustomRange && period === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      onPress={() => {
                        setUseCustomRange(false);
                        setPeriod(item.key);
                      }}
                      style={[
                        styles.periodChip,
                        active
                          ? styles.periodChipActive
                          : { backgroundColor: palette.chipIdle },
                      ]}
                    >
                      <Text
                        style={[
                          styles.periodChipText,
                          active
                            ? styles.periodChipTextActive
                            : { color: palette.chipIdleText },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  onPress={() => setUseCustomRange((v) => !v)}
                  style={[
                    styles.periodChip,
                    useCustomRange
                      ? styles.periodChipActive
                      : { backgroundColor: palette.chipIdle },
                  ]}
                >
                  <Text
                    style={[
                      styles.periodChipText,
                      useCustomRange
                        ? styles.periodChipTextActive
                        : { color: palette.chipIdleText },
                    ]}
                  >
                    Dates perso
                  </Text>
                </TouchableOpacity>
              </View>

              {useCustomRange ? (
                <View
                  style={[
                    styles.panelCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.panelTitle, { color: palette.text }]}>
                    Plage de dates personnalisée (AAAA-MM-JJ)
                  </Text>
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.fieldLabel, { color: palette.muted }]}
                      >
                        Du
                      </Text>
                      <TextInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: palette.subCard,
                            color: palette.text,
                            borderColor: palette.border,
                          },
                        ]}
                        value={dateFrom}
                        onChangeText={setDateFrom}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.fieldLabel, { color: palette.muted }]}
                      >
                        Au
                      </Text>
                      <TextInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: palette.subCard,
                            color: palette.text,
                            borderColor: palette.border,
                          },
                        ]}
                        value={dateTo}
                        onChangeText={setDateTo}
                      />
                    </View>
                  </View>
                  {dateRangeError ? (
                    <Text style={styles.errorText}>{dateRangeError}</Text>
                  ) : null}
                  <TouchableOpacity
                    onPress={handleApplyDateRange}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>
                      Appliquer la plage
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={isWideScreen ? styles.wideGrid : undefined}>
                <View style={isWideScreen ? styles.wideCol : undefined}>
                  <View
                    style={[
                      styles.summaryCard,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <View style={styles.summaryHeader}>
                      <Text
                        style={[styles.summaryTitle, { color: palette.text }]}
                      >
                        Bilan comptable
                      </Text>
                      <Text style={styles.summaryBadge}>
                        {summary.soldCount} vente
                        {summary.soldCount > 1 ? 's' : ''}
                      </Text>
                    </View>

                    <View style={styles.summaryRow}>
                      <View style={styles.summaryMetric}>
                        <Text
                          style={[styles.summaryLabel, { color: palette.muted }]}
                        >
                          Bénéfice net articles
                        </Text>
                        <Text
                          style={[
                            styles.summaryMainValue,
                            {
                              color:
                                summary.netProfit >= 0
                                  ? VINTED_THEME.accent
                                  : '#dc2626',
                            },
                          ]}
                        >
                          {formatCurrency(summary.netProfit)}
                        </Text>
                      </View>

                      <View style={styles.summaryMetric}>
                        <Text
                          style={[styles.summaryLabel, { color: palette.muted }]}
                        >
                          CA encaissé
                        </Text>
                        <Text
                          style={[
                            styles.summaryMainValue,
                            { color: palette.text },
                          ]}
                        >
                          {formatCurrency(summary.cashRevenue)}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.summaryDivider,
                        { backgroundColor: palette.border },
                      ]}
                    />

                    <View style={styles.summaryRow}>
                      <View style={styles.summaryMetric}>
                        <Text
                          style={[styles.summaryLabel, { color: palette.muted }]}
                        >
                          Stock actif
                        </Text>
                        <Text
                          style={[
                            styles.summarySubValue,
                            { color: palette.text },
                          ]}
                        >
                          {formatCurrency(summary.stockValue)} (
                          {summary.inStockCount})
                        </Text>
                      </View>

                      <View style={styles.summaryMetric}>
                        <Text
                          style={[styles.summaryLabel, { color: palette.muted }]}
                        >
                          Stock dormant
                        </Text>
                        <Text
                          style={[
                            styles.summarySubValue,
                            { color: palette.text },
                          ]}
                        >
                          {formatCurrency(summary.dormantStockValue)} (
                          {summary.dormantCount})
                        </Text>
                      </View>
                    </View>

                    <View style={styles.goalSection}>
                      <View style={styles.goalHeader}>
                        <Text
                          style={[styles.summaryLabel, { color: palette.muted }]}
                        >
                          Objectif ({formatCurrency(summary.activeGoal)})
                        </Text>
                        <Text style={styles.goalPercent}>
                          {summary.goalProgressPercent}%
                        </Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${clampedGoalProgress}%` },
                          ]}
                        />
                      </View>
                    </View>

                    <View
                      style={[
                        styles.summaryDivider,
                        { backgroundColor: palette.border },
                      ]}
                    />

                    <View style={styles.kpiGrid}>
                      <Text style={[styles.kpiItem, { color: palette.muted }]}>
                        Panier moyen :{' '}
                        <Text style={{ color: palette.text, fontWeight: '700' }}>
                          {formatCurrency(comparisonStats.avgBasket)}
                        </Text>
                      </Text>
                      <Text style={[styles.kpiItem, { color: palette.muted }]}>
                        Rotation :{' '}
                        <Text style={{ color: palette.text, fontWeight: '700' }}>
                          {comparisonStats.avgTurnoverDays} j
                        </Text>
                      </Text>
                      <Text style={[styles.kpiItem, { color: palette.muted }]}>
                        Marge moy. :{' '}
                        <Text style={{ color: palette.text, fontWeight: '700' }}>
                          {comparisonStats.avgMarginPct.toFixed(1)}%
                        </Text>
                      </Text>
                      <Text style={[styles.kpiItem, { color: palette.muted }]}>
                        Veille dormant :{' '}
                        <Text style={{ color: '#d97706', fontWeight: '700' }}>
                          {comparisonStats.nearDormantCount}
                        </Text>
                      </Text>
                      <Text style={[styles.kpiItem, { color: palette.muted }]}>
                        Paiements attente :{' '}
                        <Text style={{ color: '#0284c7', fontWeight: '700' }}>
                          {comparisonStats.pendingCount}
                        </Text>
                      </Text>
                      <Text style={[styles.kpiItem, { color: palette.muted }]}>
                        Litiges / retours :{' '}
                        <Text style={{ color: '#dc2626', fontWeight: '700' }}>
                          {comparisonStats.disputeCount}
                        </Text>
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.summaryDivider,
                        { backgroundColor: palette.border },
                      ]}
                    />

                    <View style={styles.opsSummaryRow}>
                      <Text style={[styles.opsText, { color: palette.muted }]}>
                        Recettes :{' '}
                        <Text
                          style={{
                            color: VINTED_THEME.accent,
                            fontWeight: '700',
                          }}
                        >
                          +{formatCurrency(totalIncome)}
                        </Text>
                      </Text>
                      <Text style={[styles.opsText, { color: palette.muted }]}>
                        Dépenses :{' '}
                        <Text style={{ color: '#dc2626', fontWeight: '700' }}>
                          -{formatCurrency(totalExpense)}
                        </Text>
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.combinedRow,
                        { borderTopColor: palette.border },
                      ]}
                    >
                      <Text
                        style={[styles.combinedLabel, { color: palette.text }]}
                      >
                        Résultat global combiné (Articles + Opérations)
                      </Text>
                      <Text
                        style={[
                          styles.combinedValue,
                          {
                            color:
                              combinedGlobalNet >= 0
                                ? VINTED_THEME.accent
                                : '#dc2626',
                          },
                        ]}
                      >
                        {formatCurrency(combinedGlobalNet)}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.panelCard,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <View style={styles.sectionHeaderRow}>
                      <Text style={[styles.panelTitle, { color: palette.text }]}>
                        Classement catégories
                      </Text>
                      <TouchableOpacity
                        onPress={() => setShowMonthlyReport((v) => !v)}
                      >
                        <Text style={styles.linkAction}>
                          {showMonthlyReport
                            ? 'Masquer récap mensuel'
                            : 'Récap mensuel'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {topCategories.length === 0 ? (
                      <Text style={[styles.articleMeta, { color: palette.muted }]}>
                        Aucune donnée de catégorie pour le moment.
                      </Text>
                    ) : (
                      topCategories.map((catItem, index) => (
                        <View key={catItem.category} style={styles.rankRow}>
                          <Text style={[styles.rankText, { color: palette.text }]}>
                            #{index + 1} {catItem.category} ({catItem.count})
                          </Text>
                          <Text
                            style={[
                              styles.rankValue,
                              {
                                color:
                                  catItem.profit >= 0
                                    ? VINTED_THEME.accent
                                    : '#dc2626',
                              },
                            ]}
                          >
                            {formatCurrency(catItem.profit)}
                          </Text>
                        </View>
                      ))
                    )}

                    {showMonthlyReport ? (
                      <View
                        style={[styles.sellBox, { borderTopColor: palette.border }]}
                      >
                        <Text
                          style={[styles.sellBoxTitle, { color: palette.text }]}
                        >
                          Récapitulatif par mois
                        </Text>
                        {monthlyBreakdown.map((m) => (
                          <View key={m.month} style={styles.rankRow}>
                            <Text
                              style={[
                                styles.articleMeta,
                                { color: palette.muted },
                              ]}
                            >
                              {m.month} • {m.soldCount} vente(s) • CA{' '}
                              {formatCurrency(m.salesCa)}
                            </Text>
                            <Text
                              style={[
                                styles.rankValue,
                                {
                                  color:
                                    m.netProfit >= 0
                                      ? VINTED_THEME.accent
                                      : '#dc2626',
                                },
                              ]}
                            >
                              {formatCurrency(m.netProfit)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={isWideScreen ? styles.wideCol : undefined}>
                  {settings.showCharts ? (
                    <ChartsSection
                      monthlySeries={monthlySeries}
                      categoryProfits={categoryProfits}
                    />
                  ) : null}

                  <View
                    style={[
                      styles.balanceCard,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.balanceLabel, { color: palette.muted }]}
                    >
                      Solde actuel (opérations)
                    </Text>
                    <Text
                      style={[
                        styles.balanceValue,
                        {
                          color:
                            balance >= 0 ? VINTED_THEME.accent : '#dc2626',
                        },
                      ]}
                    >
                      {formatCurrency(balance)}
                    </Text>
                    {recurringExpense > 0 ? (
                      <Text
                        style={[styles.articleMeta, { color: palette.muted }]}
                      >
                        Dont charges récurrentes : -
                        {formatCurrency(recurringExpense)}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.list}>
                    {transactions.length === 0 ? (
                      <Text style={[styles.emptyText, { color: palette.muted }]}>
                        Aucune opération enregistrée.
                      </Text>
                    ) : (
                      transactions.map((item) => (
                        <View
                          key={item.id}
                          style={[
                            styles.transactionRow,
                            {
                              backgroundColor: palette.card,
                              borderColor: palette.border,
                            },
                          ]}
                        >
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text
                              style={[styles.itemLabel, { color: palette.text }]}
                            >
                              {item.label}
                            </Text>
                            <Text
                              style={[
                                styles.articleMeta,
                                { color: palette.muted },
                              ]}
                            >
                              {item.opCategory || 'Autre'}
                              {item.date ? ` • ${item.date}` : ''}
                              {item.recurring ? ' • Récurrente' : ''}
                            </Text>
                          </View>
                          <View style={styles.transactionRight}>
                            <Text
                              style={[
                                styles.itemAmount,
                                {
                                  color:
                                    item.type === 'income'
                                      ? VINTED_THEME.accent
                                      : '#dc2626',
                                },
                              ]}
                            >
                              {item.type === 'income' ? '+' : '-'}
                              {formatCurrency(item.amount)}
                            </Text>
                            <TouchableOpacity
                              onPress={() => removeTransaction(item.id)}
                              style={styles.deleteChip}
                            >
                              <Text style={styles.deleteChipText}>×</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))
                    )}
                  </View>

                  <View
                    style={[
                      styles.panelCard,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                        marginTop: 12,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => setShowSettings((v) => !v)}
                      style={styles.sectionHeaderRow}
                    >
                      <Text
                        style={[
                          styles.panelTitle,
                          { color: palette.text, marginBottom: 0 },
                        ]}
                      >
                        Paramètres Vita Pro
                      </Text>
                      <Text style={styles.linkAction}>
                        {showSettings ? 'Masquer' : 'Afficher'}
                      </Text>
                    </TouchableOpacity>

                    {showSettings ? (
                      <View style={{ marginTop: 10 }}>
                        <Text
                          style={[styles.fieldLabel, { color: palette.muted }]}
                        >
                          Seuil stock dormant (jours)
                        </Text>
                        <TextInput
                          style={[
                            styles.input,
                            {
                              backgroundColor: palette.subCard,
                              color: palette.text,
                              borderColor: palette.border,
                            },
                          ]}
                          keyboardType="number-pad"
                          value={dormantDaysInput}
                          onChangeText={setDormantDaysInput}
                        />

                        <Text
                          style={[styles.fieldLabel, { color: palette.muted }]}
                        >
                          Objectif mensuel de base (€)
                        </Text>
                        <TextInput
                          style={[
                            styles.input,
                            {
                              backgroundColor: palette.subCard,
                              color: palette.text,
                              borderColor: palette.border,
                            },
                          ]}
                          keyboardType="decimal-pad"
                          value={monthlyGoalInput}
                          onChangeText={setMonthlyGoalInput}
                        />

                        <Text
                          style={[styles.fieldLabel, { color: palette.muted }]}
                        >
                          Objectif spécifique période active ({period}) (€)
                        </Text>
                        <TextInput
                          style={[
                            styles.input,
                            {
                              backgroundColor: palette.subCard,
                              color: palette.text,
                              borderColor: palette.border,
                            },
                          ]}
                          keyboardType="decimal-pad"
                          value={periodGoalInput}
                          onChangeText={setPeriodGoalInput}
                        />

                        <View style={styles.twoColRow}>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.fieldLabel,
                                { color: palette.muted },
                              ]}
                            >
                              Commission (%)
                            </Text>
                            <TextInput
                              style={[
                                styles.input,
                                {
                                  backgroundColor: palette.subCard,
                                  color: palette.text,
                                  borderColor: palette.border,
                                },
                              ]}
                              keyboardType="decimal-pad"
                              value={defaultPlatformFeeInput}
                              onChangeText={setDefaultPlatformFeeInput}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.fieldLabel,
                                { color: palette.muted },
                              ]}
                            >
                              Port / emballage (€)
                            </Text>
                            <TextInput
                              style={[
                                styles.input,
                                {
                                  backgroundColor: palette.subCard,
                                  color: palette.text,
                                  borderColor: palette.border,
                                },
                              ]}
                              keyboardType="decimal-pad"
                              value={defaultShippingInput}
                              onChangeText={setDefaultShippingInput}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.fieldLabel,
                                { color: palette.muted },
                              ]}
                            >
                              Frais fixe (€)
                            </Text>
                            <TextInput
                              style={[
                                styles.input,
                                {
                                  backgroundColor: palette.subCard,
                                  color: palette.text,
                                  borderColor: palette.border,
                                },
                              ]}
                              keyboardType="decimal-pad"
                              value={defaultFixedFeeInput}
                              onChangeText={setDefaultFixedFeeInput}
                            />
                          </View>
                        </View>

                        <Text
                          style={[styles.fieldLabel, { color: palette.muted }]}
                        >
                          Séparateur CSV & affichage
                        </Text>
                        <View style={styles.categoryRow}>
                          <TouchableOpacity
                            onPress={() =>
                              setSettings((prev) => ({
                                ...prev,
                                csvDelimiter: ';',
                              }))
                            }
                            style={[
                              styles.miniChip,
                              settings.csvDelimiter === ';'
                                ? styles.miniChipActive
                                : { backgroundColor: palette.chipIdle },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                settings.csvDelimiter === ';'
                                  ? styles.miniChipTextActive
                                  : { color: palette.chipIdleText },
                              ]}
                            >
                              Point-virgule (;)
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              setSettings((prev) => ({
                                ...prev,
                                csvDelimiter: ',',
                              }))
                            }
                            style={[
                              styles.miniChip,
                              settings.csvDelimiter === ','
                                ? styles.miniChipActive
                                : { backgroundColor: palette.chipIdle },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                settings.csvDelimiter === ','
                                  ? styles.miniChipTextActive
                                  : { color: palette.chipIdleText },
                              ]}
                            >
                              Virgule (,)
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              setSettings((prev) => ({
                                ...prev,
                                compactView: !prev.compactView,
                              }))
                            }
                            style={[
                              styles.miniChip,
                              settings.compactView
                                ? styles.miniChipActive
                                : { backgroundColor: palette.chipIdle },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                settings.compactView
                                  ? styles.miniChipTextActive
                                  : { color: palette.chipIdleText },
                              ]}
                            >
                              {settings.compactView
                                ? 'Vue compacte'
                                : 'Vue détaillée'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              setSettings((prev) => ({
                                ...prev,
                                showCharts: !prev.showCharts,
                              }))
                            }
                            style={[
                              styles.miniChip,
                              settings.showCharts
                                ? styles.miniChipActive
                                : { backgroundColor: palette.chipIdle },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                settings.showCharts
                                  ? styles.miniChipTextActive
                                  : { color: palette.chipIdleText },
                              ]}
                            >
                              {settings.showCharts
                                ? 'Graphiques ON'
                                : 'Graphiques OFF'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {settingsError ? (
                          <Text style={styles.errorText}>{settingsError}</Text>
                        ) : null}
                        {settingsFeedback ? (
                          <Text style={styles.okText}>{settingsFeedback}</Text>
                        ) : null}

                        <TouchableOpacity
                          onPress={saveSettings}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>
                            Enregistrer les réglages
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {/* PAGE 4 : IMPORT / EXPORT */}
          {activeTab === 'io' ? (
            <View>
              <View
                style={[
                  styles.panelCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.panelTitle, { color: palette.text }]}>
                  Sauvegarde JSON
                </Text>
                <View style={styles.twoColRow}>
                  <TouchableOpacity
                    onPress={handleExportJsonSnapshot}
                    style={[styles.exportButton, { flex: 1, marginBottom: 10 }]}
                  >
                    <Text style={styles.exportButtonText}>Exporter JSON</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleImportJsonSnapshot}
                    style={[styles.addButton, { flex: 1, marginBottom: 10 }]}
                  >
                    <Text style={styles.addButtonText}>Importer JSON</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.subCard,
                      color: palette.text,
                      borderColor: palette.border,
                      minHeight: 72,
                    },
                  ]}
                  multiline
                  placeholder="Collez ici un JSON à importer pour restaurer vos données..."
                  placeholderTextColor={palette.muted}
                  value={jsonTransferText}
                  onChangeText={(val) => {
                    setJsonTransferText(val);
                    if (jsonError) setJsonError('');
                  }}
                />
                {jsonError ? (
                  <Text style={styles.errorText}>{jsonError}</Text>
                ) : null}

                <View style={styles.twoColRow}>
                  <TouchableOpacity
                    onPress={clearSoldArticles}
                    style={[
                      styles.miniCancelBtn,
                      { flex: 1, backgroundColor: palette.chipIdle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniCancelBtnText,
                        { color: palette.chipIdleText },
                      ]}
                    >
                      Vider vendus
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={clearAllTransactions}
                    style={[
                      styles.actionPillRed,
                      { flex: 1, alignItems: 'center' },
                    ]}
                  >
                    <Text style={styles.actionPillRedText}>Vider opérations</Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.twoColRow, { marginTop: 4 }]}>
                  <TouchableOpacity
                    onPress={resetAllDataToEmpty}
                    style={[
                      styles.actionPillRed,
                      { flex: 1, alignItems: 'center' },
                    ]}
                  >
                    <Text style={styles.actionPillRedText}>
                      Réinitialiser à vide (0)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={resetSampleArticles}
                    style={[
                      styles.miniCancelBtn,
                      { flex: 1, backgroundColor: palette.chipIdle, marginBottom: 0 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniCancelBtnText,
                        { color: palette.chipIdleText },
                      ]}
                    >
                      Démo
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View
                style={[
                  styles.panelCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.panelTitle, { color: palette.text }]}>
                  Export CSV
                </Text>
                <View style={styles.categoryRow}>
                  {[
                    { key: 'all', label: 'Tout' },
                    { key: 'articles', label: 'Articles' },
                    { key: 'operations', label: 'Opérations' },
                    { key: 'summary', label: 'Synthèse' },
                  ].map((m) => {
                    const active = exportMode === m.key;
                    return (
                      <TouchableOpacity
                        key={m.key}
                        onPress={() => setExportMode(m.key)}
                        style={[
                          styles.miniChip,
                          active
                            ? styles.miniChipActive
                            : { backgroundColor: palette.chipIdle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active
                              ? styles.miniChipTextActive
                              : { color: palette.chipIdleText },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  onPress={handleExportCsv}
                  disabled={isExporting}
                  style={[styles.exportButton, isExporting && { opacity: 0.65 }]}
                >
                  <Text style={styles.exportButtonText}>
                    {isExporting
                      ? 'Export en cours...'
                      : `Exporter CSV (${exportMode})`}
                  </Text>
                </TouchableOpacity>
              </View>

              <View
                style={[
                  styles.panelCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.panelTitle, { color: palette.text }]}>
                  Journal des actions ({activityLog.length})
                </Text>
                {activityLog.length === 0 ? (
                  <Text style={[styles.articleMeta, { color: palette.muted }]}>
                    Aucune action récente enregistrée.
                  </Text>
                ) : (
                  activityLog.map((entry) => (
                    <Text
                      key={entry.id}
                      style={[styles.articleMeta, { color: palette.muted }]}
                    >
                      [{entry.at}] {entry.text}
                    </Text>
                  ))
                )}
              </View>
            </View>
          ) : null}
        </ScrollView>

        {/* Barre d'onglets inférieure : Stock | Ajouter | Compta | Import / Export */}
        <View
          style={[
            styles.bottomTabBar,
            { backgroundColor: palette.card, borderTopColor: palette.border },
          ]}
        >
          {[
            { key: 'stock', label: 'Stock' },
            { key: 'add', label: 'Ajouter' },
            { key: 'compta', label: 'Compta' },
            { key: 'io', label: 'Import / Export' },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[
                  styles.bottomTabItem,
                  isActive && { backgroundColor: VINTED_THEME.accentSoft },
                ]}
              >
                <Text
                  style={[
                    styles.bottomTabLabel,
                    { color: palette.muted },
                    isActive && styles.bottomTabLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: VINTED_THEME.bg,
  },
  topHeader: {
    paddingTop: Platform.OS === 'android' ? 36 : 12,
    paddingBottom: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: VINTED_THEME.textPrimary,
  },
  storageHint: {
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  versionBadge: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  versionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  ghostButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  ghostButtonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 140,
    flexGrow: 1,
  },
  emptyStateScreen: {
    flex: 1,
    minHeight: 380,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptyStateSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  emptyPrimaryButton: {
    backgroundColor: VINTED_THEME.accent,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  emptyPrimaryButtonText: {
    color: VINTED_THEME.accentText,
    fontSize: 14,
    fontWeight: '700',
  },
  bottomTabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 18 : 12,
    paddingHorizontal: 8,
    gap: 6,
  },
  bottomTabItem: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomTabLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  bottomTabLabelActive: {
    color: VINTED_THEME.accent,
    fontWeight: '700',
  },
  statusBanner: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusFeedback: {
    fontSize: 12,
    fontWeight: '600',
  },
  wideGrid: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
  },
  wideCol: {
    flex: 1,
  },
  undoBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
    borderWidth: 1,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    gap: 8,
  },
  undoText: {
    flex: 1,
    color: '#92400e',
    fontSize: 13,
    fontWeight: '600',
  },
  undoBtn: {
    backgroundColor: '#d97706',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  undoBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12,
  },
  panelCard: {
    backgroundColor: VINTED_THEME.surface,
    padding: 14,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: VINTED_THEME.textPrimary,
    marginBottom: 10,
  },
  linkAction: {
    fontSize: 12,
    fontWeight: '700',
    color: VINTED_THEME.accent,
  },
  fieldLabel: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 4,
    fontWeight: '600',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  miniChip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  miniChipActive: {
    backgroundColor: VINTED_THEME.textPrimary,
  },
  miniChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  miniChipTextActive: {
    color: '#ffffff',
  },
  periodRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  periodChip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  periodChipActive: {
    backgroundColor: VINTED_THEME.accent,
  },
  periodChipText: {
    fontWeight: '600',
  },
  periodChipTextActive: {
    color: '#ffffff',
  },
  summaryCard: {
    backgroundColor: VINTED_THEME.surface,
    padding: 16,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: VINTED_THEME.textPrimary,
  },
  summaryBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: VINTED_THEME.accent,
    backgroundColor: VINTED_THEME.accentSoft,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryMetric: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 12,
    color: VINTED_THEME.textSecondary,
    marginBottom: 4,
  },
  summaryMainValue: {
    fontSize: 20,
    fontWeight: '700',
    color: VINTED_THEME.textPrimary,
  },
  summarySubValue: {
    fontSize: 15,
    fontWeight: '700',
    color: VINTED_THEME.textPrimary,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: VINTED_THEME.border,
    marginVertical: 12,
  },
  goalSection: {
    marginTop: 12,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalPercent: {
    fontSize: 12,
    fontWeight: '700',
    color: VINTED_THEME.accent,
  },
  progressTrack: {
    height: 8,
    backgroundColor: VINTED_THEME.border,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: {
    height: '100%',
    backgroundColor: VINTED_THEME.accent,
    borderRadius: 999,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiItem: {
    width: '47%',
    fontSize: 12,
  },
  opsSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    rowGap: 4,
  },
  opsText: {
    fontSize: 13,
    color: '#334155',
  },
  combinedRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: VINTED_THEME.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  combinedLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  combinedValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  rankRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 8,
  },
  rankText: {
    fontSize: 13,
    fontWeight: '600',
  },
  rankValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  exportButton: {
    padding: 13,
    borderRadius: 8,
    backgroundColor: VINTED_THEME.accent,
    marginBottom: 4,
  },
  exportButtonText: {
    color: '#ffffff',
    textAlign: 'center',
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontWeight: '700',
    fontSize: 16,
    color: VINTED_THEME.textPrimary,
  },
  addArticleBtn: {
    backgroundColor: VINTED_THEME.accent,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  addArticleBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  sortChip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  sortChipActive: {
    backgroundColor: VINTED_THEME.accent,
  },
  sortChipText: {
    fontWeight: '600',
  },
  sortChipTextActive: {
    color: '#ffffff',
  },
  articleCard: {
    backgroundColor: VINTED_THEME.surface,
    padding: 14,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
  },
  itemRowInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkBoxActive: {
    backgroundColor: VINTED_THEME.accent,
    borderColor: VINTED_THEME.accent,
  },
  checkBoxText: {
    fontSize: 13,
    fontWeight: '800',
  },
  articleMeta: {
    fontSize: 12,
    color: VINTED_THEME.textSecondary,
    marginTop: 2,
  },
  articleNote: {
    fontSize: 12,
    color: '#475569',
    fontStyle: 'italic',
    marginTop: 4,
  },
  warnBadge: {
    fontSize: 11,
    color: '#b45309',
    backgroundColor: '#fef3c7',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    fontWeight: '700',
    marginTop: 4,
  },
  marginText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  articleActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionPillGreen: {
    backgroundColor: VINTED_THEME.accentSoft,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  actionPillGreenText: {
    color: VINTED_THEME.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  actionPillNeutral: {
    backgroundColor: '#eef0f2',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  actionPillNeutralText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
  },
  actionPillRed: {
    backgroundColor: '#fee2e2',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  actionPillRedText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
  },
  actionPillDangerSolid: {
    backgroundColor: '#dc2626',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  actionPillDangerSolidText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  sellBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: VINTED_THEME.border,
  },
  sellBoxTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: VINTED_THEME.textPrimary,
    marginBottom: 8,
  },
  smallInput: {
    backgroundColor: VINTED_THEME.subSurface,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
    fontSize: 14,
    color: VINTED_THEME.textPrimary,
  },
  dateQuickBtn: {
    backgroundColor: '#eef0f2',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  dateQuickBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  miniSaveBtn: {
    backgroundColor: VINTED_THEME.accent,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  miniSaveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  miniCancelBtn: {
    backgroundColor: '#eef0f2',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  miniCancelBtnText: {
    color: '#334155',
    fontWeight: '700',
    fontSize: 13,
  },
  secondaryButton: {
    backgroundColor: VINTED_THEME.accent,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  balanceCard: {
    backgroundColor: VINTED_THEME.surface,
    padding: 18,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
  },
  balanceLabel: {
    fontSize: 14,
    color: VINTED_THEME.textSecondary,
    marginBottom: 4,
  },
  balanceValue: {
    fontSize: 26,
    fontWeight: '700',
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  typeButton: {
    flex: 1,
    padding: 13,
    borderRadius: 8,
    backgroundColor: '#eef0f2',
    alignItems: 'center',
  },
  typeButtonActiveExpense: {
    backgroundColor: '#fecaca',
  },
  typeButtonActiveIncome: {
    backgroundColor: '#bbf7d0',
  },
  typeText: {
    fontWeight: '600',
    color: VINTED_THEME.textPrimary,
  },
  input: {
    backgroundColor: VINTED_THEME.surface,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 15,
    color: VINTED_THEME.textPrimary,
  },
  okText: {
    fontSize: 12,
    color: VINTED_THEME.accent,
    fontWeight: '700',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 10,
    fontWeight: '600',
  },
  addButton: {
    backgroundColor: VINTED_THEME.accent,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  addButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 16,
  },
  list: {
    flex: 1,
  },
  emptyText: {
    textAlign: 'center',
    color: VINTED_THEME.textSecondary,
    marginTop: 20,
  },
  transactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: VINTED_THEME.surface,
    padding: 14,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: VINTED_THEME.border,
  },
  transactionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteChip: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteChipText: {
    color: '#dc2626',
    fontWeight: '700',
    fontSize: 15,
    lineHeight: 16,
  },
  itemLabel: {
    fontSize: 16,
    color: VINTED_THEME.textPrimary,
    fontWeight: '600',
  },
  itemAmount: {
    fontSize: 16,
    fontWeight: '700',
  },
});