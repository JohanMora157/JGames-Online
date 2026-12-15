export type Signal =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: RTCIceCandidateInit }

export function parseSignal(value: unknown): Signal | null {
  if (!value || typeof value !== 'object' || !('type' in value)) return null
  if ((value.type === 'offer' || value.type === 'answer') &&
    'sdp' in value && typeof value.sdp === 'string' && value.sdp.length <= 16_384) return { type: value.type, sdp: value.sdp }
  if (value.type === 'ice' && 'candidate' in value && value.candidate && typeof value.candidate === 'object') {
    const candidate = value.candidate as RTCIceCandidateInit
    if (typeof candidate.candidate === 'string' && candidate.candidate.length <= 1024 &&
      (candidate.sdpMid === null || typeof candidate.sdpMid === 'string') &&
      (candidate.sdpMLineIndex === null || candidate.sdpMLineIndex === 0)) return { type: 'ice', candidate }
  }
  return null
}

export function connectPeer(options: {
  host: boolean; iceServers?: RTCIceServer[]; signal: (message: Signal) => void
  receive: (value: unknown, reliable: boolean) => void; status: (state: 'connected' | 'failed') => void
}) {
  const connection = new RTCPeerConnection({ iceServers: options.iceServers ?? [] })
  let control: RTCDataChannel | undefined
  let snapshots: RTCDataChannel | undefined
  const pending: RTCIceCandidateInit[] = []
  let closed = false
  let connected = false
  let remoteSet = false
  let reconnect: ReturnType<typeof setTimeout> | undefined
  let processing = Promise.resolve()
  const timeout = setTimeout(fail, 14_000)

  function fail() {
    if (!closed) { close(); options.status('failed') }
  }

  function close() {
    if (closed) return
    closed = true
    clearTimeout(timeout)
    clearTimeout(reconnect)
    pending.length = 0
    control?.close()
    snapshots?.close()
    connection.close()
  }

  function bind(channel: RTCDataChannel) {
    const reliable = channel.label === 'control'
    if (reliable && !control) control = channel
    else if (channel.label === 'state' && !snapshots) snapshots = channel
    else { channel.close(); return }
    channel.onopen = () => {
      if (!connected && control?.readyState === 'open' && snapshots?.readyState === 'open') {
        connected = true
        clearTimeout(timeout)
        options.status('connected')
      }
    }
    channel.onclose = fail
    channel.onerror = fail
    channel.onmessage = event => {
      if (typeof event.data !== 'string' || event.data.length > (reliable ? 16_384 : 8192)) return
      let parsed: unknown
      try { parsed = JSON.parse(event.data) } catch { return }
      options.receive(parsed, reliable)
    }
  }
  connection.ondatachannel = event => bind(event.channel)
  connection.onicecandidate = event => {
    if (event.candidate && !closed) options.signal({ type: 'ice', candidate: event.candidate.toJSON() })
  }
  connection.onconnectionstatechange = () => {
    if (connection.connectionState === 'failed') fail()
    else if (connection.connectionState === 'disconnected' && !reconnect) reconnect = setTimeout(fail, 10_000)
    else if (connection.connectionState === 'connected') {
      clearTimeout(reconnect)
      reconnect = undefined
    }
  }
  if (options.host) {
    bind(connection.createDataChannel('control'))
    bind(connection.createDataChannel('state', { ordered: false, maxRetransmits: 0 }))
  }

  return {
    async offer() {
      if (!options.host || closed) return
      try {
        const offer = await connection.createOffer()
        await connection.setLocalDescription(offer)
        if (offer.sdp && !closed) options.signal({ type: 'offer', sdp: offer.sdp })
      } catch { fail() }
    },
    signal(signal: Signal) {
      if (closed) return
      processing = processing.then(async () => {
        if (closed) return
        if (signal.type === 'ice') {
          if (remoteSet) await connection.addIceCandidate(signal.candidate)
          else if (pending.length < 32) pending.push(signal.candidate)
          return
        }
        if (remoteSet || (options.host ? signal.type !== 'answer' : signal.type !== 'offer')) return
        await connection.setRemoteDescription({ type: signal.type, sdp: signal.sdp })
        remoteSet = true
        for (const candidate of pending.splice(0)) await connection.addIceCandidate(candidate)
        if (!options.host) {
          const answer = await connection.createAnswer()
          await connection.setLocalDescription(answer)
          if (answer.sdp && !closed) options.signal({ type: 'answer', sdp: answer.sdp })
        }
      }).catch(fail)
    },
    send(payload: unknown, reliable = false) {
      const channel = reliable ? control : snapshots
      if (closed || channel?.readyState !== 'open' || channel.bufferedAmount > 32_768) return false
      const encoded = JSON.stringify(payload)
      if (!encoded || encoded.length > (reliable ? 16_384 : 8192)) return false
      try { channel.send(encoded); return true } catch { return false }
    },
    close,
  }
}
