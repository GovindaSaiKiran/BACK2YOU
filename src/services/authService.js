import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db, firebaseConfigError, isFirebaseConfigured } from '../lib/firebase'

function ensureFirebaseReady() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(firebaseConfigError || 'Firebase is not configured.')
  }
}

export function getFriendlyAuthError(error) {
  const code = error?.code || ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.'
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.'
    case 'auth/weak-password':
      return 'Password is too weak. Please choose at least 8 characters with uppercase and numbers.'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.'
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication service. Check your connection.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Authentication Console.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completion. Please try again.'
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.'
    case 'auth/cancelled-popup-request':
      return 'Sign-in popup was superseded by another request. Please try again.'
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Sign in with your email and password instead.'
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google sign-in. Add it in Firebase Console → Authentication → Settings → Authorized domains.'
    case 'auth/configuration-not-found':
      return 'Firebase Authentication is not set up for this project yet. Open Firebase Console → Authentication → Get started, and enable Email/Password sign-in.'
    case 'permission-denied':
      return 'Account created in Auth, but Firestore denied writing your profile. Publish firestore.rules in Firebase Console → Firestore Database → Rules.'
    case 'unavailable':
      return 'Firestore database is currently unreachable or not yet created in Firebase Console.'
    default:
      return error?.message || 'Authentication failed. Please try again.'
  }
}

export async function createUserProfileDocument(user, displayName) {
  ensureFirebaseReady()
  const userRef = doc(db, 'users', user.uid)
  const existing = await getDoc(userRef)

  if (!existing.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      displayName: displayName || user.displayName || '',
      email: user.email || '',
      role: 'user',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  }
  return userRef
}

export async function fetchUserProfile(uid) {
  if (!isFirebaseConfigured || !db || !uid) return null
  const userRef = doc(db, 'users', uid)
  const snap = await getDoc(userRef)
  return snap.exists() ? snap.data() : null
}

export async function signInWithEmail({ email, password, rememberMe = true }) {
  ensureFirebaseReady()
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence,
  )
  const credential = await signInWithEmailAndPassword(auth, email, password)
  return credential.user
}

export async function signInWithGoogle({ rememberMe = true } = {}) {
  ensureFirebaseReady()
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence,
  )
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const credential = await signInWithPopup(auth, provider)
  await createUserProfileDocument(credential.user, credential.user.displayName)
  return credential.user
}

export async function signUpWithEmail({ fullName, email, password }) {
  ensureFirebaseReady()
  const credential = await createUserWithEmailAndPassword(auth, email, password)
  if (fullName) {
    await updateProfile(credential.user, { displayName: fullName })
  }
  await createUserProfileDocument(credential.user, fullName)
  return credential.user
}

export async function requestPasswordReset(email) {
  ensureFirebaseReady()
  await sendPasswordResetEmail(auth, email)
}

export async function signOutUser() {
  ensureFirebaseReady()
  await signOut(auth)
}
