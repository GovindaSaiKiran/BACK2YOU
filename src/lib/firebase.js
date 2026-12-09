import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

const REQUIRED_KEYS = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
]

const missingKeys = REQUIRED_KEYS.filter((key) => !firebaseConfig[key])

export const isFirebaseConfigured = missingKeys.length === 0

export const firebaseConfigError = isFirebaseConfigured
  ? null
  : `Missing required Firebase environment variables for: ${missingKeys.join(', ')}. Copy .env.example to .env and provide your Firebase Web App credentials.`

if (!isFirebaseConfigured && import.meta.env.DEV) {
  console.error(`[BACK2YOU Firebase] ${firebaseConfigError}`)
}

const app = isFirebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(firebaseConfig)
  : null

const auth = app ? getAuth(app) : null
const db = app ? getFirestore(app) : null
const storage = app ? getStorage(app) : null

export function ensureFirestoreReady() {
  if (!isFirebaseConfigured || !db) {
    throw new Error(firebaseConfigError || 'Firebase Firestore is not configured.')
  }
}

export { app, auth, db, storage }
