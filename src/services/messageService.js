import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db, firebaseConfigError, isFirebaseConfigured } from '../lib/firebase'

function ensureFirestoreReady() {
  if (!isFirebaseConfigured || !db) {
    throw new Error(firebaseConfigError || 'Firebase Firestore is not configured.')
  }
}

export function subscribeToUserConversations(uid, onData, onError) {
  if (!isFirebaseConfigured || !db || !uid) {
    onData?.([])
    return () => {}
  }

  const conversationsQuery = query(
    collection(db, 'conversations'),
    where('participantUids', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc'),
  )

  return onSnapshot(
    conversationsQuery,
    (snapshot) => {
      const conversations = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }))
      onData?.(conversations)
    },
    (error) => {
      onError?.(error)
    },
  )
}

export function subscribeToConversationMessages(conversationId, onData, onError) {
  if (!isFirebaseConfigured || !db || !conversationId) {
    onData?.([])
    return () => {}
  }

  const messagesQuery = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
  )

  return onSnapshot(
    messagesQuery,
    (snapshot) => {
      const messages = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }))
      onData?.(messages)
    },
    (error) => {
      onError?.(error)
    },
  )
}

export async function sendConversationMessage(
  conversationId,
  { senderUid, senderName, text },
) {
  ensureFirestoreReady()

  if (!conversationId) {
    throw new Error('Select a conversation before sending a message.')
  }
  if (!senderUid) {
    throw new Error('You must be signed in to send messages.')
  }

  const trimmedText = (text || '').trim()
  if (!trimmedText) {
    throw new Error('Message cannot be empty.')
  }
  if (trimmedText.length > 2000) {
    throw new Error('Message must be 2000 characters or fewer.')
  }

  const msgRef = await addDoc(
    collection(db, 'conversations', conversationId, 'messages'),
    {
      senderUid,
      senderName: (senderName || '').trim() || 'Member',
      text: trimmedText,
      createdAt: serverTimestamp(),
    },
  )

  await updateDoc(doc(db, 'conversations', conversationId), {
    lastMessageText: trimmedText,
    lastMessageAt: serverTimestamp(),
  })

  return msgRef.id
}
