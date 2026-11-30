// =========================================================================
// IPS ASSET SYSTEM - SHARED FIREBASE CORE & RESTRICTED ROOMS GUARD (V3.1)
// =========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyCRotp0yrhYGc8zctl1Yo7Fknxz0AJnEZU",
  authDomain: "ips-lab-system.firebaseapp.com",
  projectId: "ips-lab-system",
  storageBucket: "ips-lab-system.firebasestorage.app",
  messagingSenderId: "475418589571",
  appId: "1:475418589571:web:ae676ffffee084c4b31eb6"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();

// Optional: Paste your Google Apps Script Web App URL here to activate automated email notifications
const IPS_EMAIL_WEBHOOK_URL = "";

const DEFAULT_LABS = ['Primary', 'Physics', 'Chemistry', 'Biology', 'Mathematics Resource'];

window.IPS = {
  user: null,
  labs: [...DEFAULT_LABS],
  labDocs: [],
  equipments: [],
  requests: [],
  movements: [],
  purchases: [],
  repairs: [],
  maSchedules: [],
  users: []
};

// Check if a room is marked as Restricted / Private (e.g., ICT Assets, Nurse Room)
function isRoomRestricted(roomName) {
  const doc = (window.IPS.labDocs || []).find(l => l.name === roomName);
  return Boolean(doc && doc.isRestricted === true);
}

// Get allowed rooms for current user (automatically hides Restricted rooms unless Super Admin or explicitly granted)
function getUserAllowedLabs(user) {
  const allDocs = window.IPS.labDocs || [];
  const allNames = allDocs.length > 0 ? allDocs.map(l => l.name) : [...DEFAULT_LABS];
  if (!user) return [];

  // Super Admin always sees every room including Restricted/Secret rooms
  if (user.role === 'Super Admin') {
    return allNames;
  }

  const explicitAccess = Array.isArray(user.allowedLabs) ? user.allowedLabs : [];
  const standardRoles = ['Admin', 'Lab Staff', 'Teacher', 'Staff', 'Office Staff'];

  return allNames.filter(roomName => {
    if (isRoomRestricted(roomName)) {
      return explicitAccess.includes(roomName) || user[roomName] === true || user[roomName] === 'true';
    }
    if (standardRoles.includes(user.role)) {
      return true;
    }
    return explicitAccess.includes(roomName) || user[roomName] === true || user[roomName] === 'true';
  });
}

// Get all room names visible to the current user (used by dropdowns across all pages)
function getAllLabNames() {
  if (window.IPS.user) {
    return getUserAllowedLabs(window.IPS.user);
  }
  const allDocs = window.IPS.labDocs || [];
  if (allDocs.length > 0) {
    return allDocs.filter(l => !l.isRestricted).map(l => l.name);
  }
  return [...DEFAULT_LABS];
}

// Helper: Determine if item is consumable/chemical (deducted permanently on approval)
function isConsumableOrChemical(eq) {
  if (!eq) return false;
  if (eq.expiryDate && eq.expiryDate.trim() !== '') return true;
  if (['Consumable', 'Chemical'].includes(eq.type)) return true;
  return false;
}

// Helper: Calculate days elapsed from a YYYY-MM-DD date string until today
function getDaysElapsed(dateStr) {
  if (!dateStr) return 0;
  const start = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((now - start
