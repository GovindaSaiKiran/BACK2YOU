import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore'
import { auth, db, isFirebaseConfigured } from '../lib/firebase'

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '')
const API_BASE = RAW_API_BASE ? `${RAW_API_BASE}/api/v1/ai` : '/api/v1/ai'

async function getAuthHeaders() {
  const currentUser = auth?.currentUser
  if (!currentUser) return {}
  const token = await currentUser.getIdToken()
  return { Authorization: `Bearer ${token}` }
}

async function parseErrorResponse(response) {
  try {
    const data = await response.json()
    return data?.detail || data?.message || `Request failed (${response.status})`
  } catch {
    return `Request failed (${response.status})`
  }
}

function readFileAsRawDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read selected image.'))
    reader.readAsDataURL(file)
  })
}

export function fileToDataUrl(file, maxDimension = 1024, quality = 0.8) {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return readFileAsRawDataUrl(file)
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl)
        const largestSide = Math.max(img.width, img.height)
        if (!largestSide) {
          resolve(readFileAsRawDataUrl(file))
          return
        }
        const scale = Math.min(1, maxDimension / largestSide)
        const width = Math.max(1, Math.round(img.width * scale))
        const height = Math.max(1, Math.round(img.height * scale))

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(readFileAsRawDataUrl(file))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const compressed = canvas.toDataURL('image/jpeg', quality)
        resolve(compressed.length > 0 ? compressed : readFileAsRawDataUrl(file))
      } catch {
        resolve(readFileAsRawDataUrl(file))
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      readFileAsRawDataUrl(file).then(resolve, reject)
    }

    img.src = objectUrl
  })
}

export async function sendAIChatStream({
  message,
  conversationId = null,
  guestHistory = [],
  imageDataUrl = null,
  onChunk,
  signal,
}) {
  const authHeaders = await getAuthHeaders()
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({
      message,
      conversationId,
      guestHistory: authHeaders.Authorization ? undefined : guestHistory,
      imageDataUrl,
    }),
    signal,
  })

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('text/event-stream') || !response.body) {
    return response.json()
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let finalPayload = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split('\n\n')
    buffer = blocks.pop() || ''

    for (const block of blocks) {
      const lines = block.split('\n')
      let eventName = 'message'
      let dataStr = ''
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim()
        }
      }
      if (!dataStr) continue
      const parsed = JSON.parse(dataStr)

      if (eventName === 'chunk' && parsed?.text) {
        onChunk?.(parsed.text)
      } else if (eventName === 'error') {
        throw new Error(parsed?.detail || 'AI assistant request failed.')
      } else if (eventName === 'done') {
        finalPayload = parsed
      }
    }
  }

  if (!finalPayload) {
    throw new Error('Assistant stream ended unexpectedly. Please retry.')
  }
  return finalPayload
}

export async function fetchAIConversations() {
  const authHeaders = await getAuthHeaders()
  const response = await fetch(`${API_BASE}/conversations`, {
    headers: { ...authHeaders },
  })
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }
  const data = await response.json()
  return data.conversations || []
}

export async function fetchAIConversationDetail(conversationId) {
  const authHeaders = await getAuthHeaders()
  const response = await fetch(
    `${API_BASE}/conversations/${encodeURIComponent(conversationId)}`,
    { headers: { ...authHeaders } },
  )
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }
  return response.json()
}

export async function deleteAIConversation(conversationId) {
  const authHeaders = await getAuthHeaders()
  const response = await fetch(
    `${API_BASE}/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: 'DELETE',
      headers: { ...authHeaders },
    },
  )
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }
  return response.json()
}

export async function executeConfirmedAction({
  actionId,
  decision = 'confirm',
  conversationId = null,
}) {
  const authHeaders = await getAuthHeaders()
  const response = await fetch(`${API_BASE}/execute-confirmed-action`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({ actionId, decision, conversationId }),
  })
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }
  return response.json()
}

export async function analyzeImageFile(file, context = '') {
  if (!file) {
    throw new Error('Please choose an image file to analyze.')
  }
  const authHeaders = await getAuthHeaders()
  const formData = new FormData()
  formData.append('file', file)
  if (context && context.trim()) {
    formData.append('context', context.trim().slice(0, 200))
  }

  const response = await fetch(`${API_BASE}/analyze-image`, {
    method: 'POST',
    headers: { ...authHeaders },
    body: formData,
  })
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }
  return response.json()
}

export function subscribeToUserAIConversations(uid, onData, onError) {
  if (!isFirebaseConfigured || !db || !uid) {
    onData?.([])
    return () => {}
  }

  const q = query(
    collection(db, 'users', uid, 'conversations'),
    orderBy('updatedAt', 'desc'),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      onData?.(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })))
    },
    (err) => {
      onError?.(err)
    },
  )
}
