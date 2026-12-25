import { createStore } from 'zustand/vanilla'
import type LocalInput from './LocalInput'

export const phonesEnabled = import.meta.env.VITE_PHONE_CONTROLS === '1'
export const service = 'https://controller.plus'

interface Sender {
  playerId: string
}
interface RoomEvents {
  join: Sender
  leave: Sender
  reconnect: Sender
  removed: Sender
  event: Sender & { event: string }
  input: Sender & { input: { buttons: number[] }; recovered?: boolean }
  error: { code?: string }
}

// SDK 仅随启用版部署。这里限定适配器使用的 relay-host 接口，普通构建无需安装 SDK。
export interface PhoneRoom {
  joinCode: string | null
  joinURL: string
  qrSVG?: string
  expires?: string
  players: Map<string, { connected: boolean }>
  session: {
    reconnect: boolean
    on(type: 'disconnected' | 'state', fn: () => void): () => void
  }
  on<K extends keyof RoomEvents>(type: K, fn: (message: RoomEvents[K]) => void): () => void
  view(id: string, view: object): void
  close(): void
}

async function createPhoneRoom(signal: AbortSignal): Promise<PhoneRoom> {
  const url = new URL(
    import.meta.env.BASE_URL + 'controller-plus/src/relay-host.mjs',
    document.baseURI,
  )
  const sdk = await import(/* @vite-ignore */ url.href)
  if (signal.aborted) throw new Error('cancelled')
  return sdk.createRoom({
    game: { id: 'battle-city-local', name: 'Battle City' },
    maxPlayers: 1,
    relay: service,
    localControllers: false,
    peer: false,
    fetchImpl: (path: string, init: RequestInit) =>
      fetch(path, {
        ...init,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: init.signal && AbortSignal.any ? AbortSignal.any([signal, init.signal]) : signal,
      }),
  })
}

export type PhoneStatus =
  | { state: 'idle' | 'connecting' | 'paired' | 'dropped' | 'reconnecting' | 'failed' | 'expired' }
  | { state: 'invite'; code: string | null; url: string; qr?: string }

const labels = {
  title: ['1 OR 2 PLAYERS', 'SELECT'],
  choose: ['CHOOSE STAGE', 'PLAY', 'BACK'],
  play: ['HOLD TO FIRE', 'FIRE', 'PAUSE'],
  paused: ['PAUSED', 'SELECT', 'RESUME'],
  retry: ['GAME OVER', 'RESTART', 'TITLE'],
  cleared: ['ALL CLEAR', 'TITLE'],
  standby: ['2 PLAYERS ONLY', 'WAIT'],
  loading: ['PLEASE WAIT', 'WAIT'],
}
type Mode = keyof typeof labels
const directions = ['up', 'down', 'left', 'right'] as const
const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']

export class PhoneMenuKey extends KeyboardEvent {}

function navigate(code: string) {
  document.dispatchEvent(new PhoneMenuKey('keydown', { code, cancelable: true }))
  document.dispatchEvent(new PhoneMenuKey('keyup', { code }))
}

// 每个二维码只对应一个本地席位。重连看房间和 playerId，不按昵称或加入顺序分配。
export class PhoneSeat {
  readonly status = createStore<PhoneStatus>(() => ({ state: 'idle' }))
  private attempt?: AbortController
  private room?: PhoneRoom
  private player?: string
  private detach: Array<() => void> = []
  private mode: Mode = 'title'
  private input?: LocalInput
  private previous: boolean[] = []
  private toggle?: () => void

  constructor(
    readonly index: number,
    readonly label: string,
    readonly color: string,
    private readonly create = createPhoneRoom,
  ) {}

  get device() {
    return this.index === 0 ? 'PHONE A' : 'PHONE B'
  }

  context(mode: Mode, input?: LocalInput, toggle?: () => void) {
    if (this.mode === mode && this.input === input && this.toggle === toggle) return
    this.release()
    this.mode = mode
    this.input = input
    this.toggle = toggle
    this.showPad()
  }

  private release() {
    this.input?.resetPhone(this.index)
  }

  private showPad() {
    if (!this.player || this.status.getState().state !== 'paired') return
    const [hint, primary, secondary] = labels[this.mode]
    this.room?.view(this.player, {
      kind: 'gamepad',
      title: 'Battle City',
      modes: ['gamepad'],
      layout: 'compact',
      move: 'dpad',
      playerLabel: this.label,
      playerColor: this.color,
      instruments: { lcd: ['BATTLE CITY', this.label + ' / ' + this.device, hint] },
      buttons: [
        { id: 'face.south', label: primary },
        ...(secondary ? [{ id: 'face.east', label: secondary }] : []),
      ],
    })
  }

  private read(buttons: number[], recovered = false) {
    const before = this.previous
    const down = buttons.map((v) => v >= 0.5)
    this.previous = down
    const pressed = (i: number) => !recovered && down[i] && !before[i]
    const mode = this.mode
    if (mode === 'loading' || mode === 'standby') return
    if ((mode === 'play' || mode === 'paused') && (pressed(1) || pressed(9))) {
      this.toggle?.()
      return
    }
    if (mode === 'play') {
      directions.forEach((key, i) => {
        if (down[i + 12] !== before[i + 12]) this.input?.button(this.index, key, down[i + 12])
      })
      if (down[0] !== before[0]) this.input?.button(this.index, 'fire', down[0])
      return
    }

    // 恢复的旧帧不能再次确认、切换暂停，或把按住的开火带进菜单。
    if (pressed(1) && (mode === 'choose' || mode === 'retry')) navigate('Escape')
    else if (pressed(0)) navigate('Enter')
    else if (mode === 'choose' || mode === 'paused' || mode === 'title') {
      const direction = arrows.findIndex((_, i) => pressed(12 + i))
      if (direction !== -1) navigate(arrows[direction])
    }
  }

  async connect() {
    if (this.attempt) return
    const attempt = new AbortController()
    this.attempt = attempt
    this.status.setState({ state: 'connecting' }, true)
    try {
      const room = await this.create(attempt.signal)
      if (attempt !== this.attempt) {
        room.close()
        return
      }
      this.room = room
      this.listen(room)
    } catch {
      if (this.attempt === attempt) this.close('failed')
    }
  }

  private listen(room: PhoneRoom) {
    const away = (state: 'reconnecting' | 'dropped') => {
      this.release()
      this.previous = []
      this.status.setState({ state }, true)
    }
    const sync = () => {
      if (this.room !== room) return
      const id = this.player ?? room.players.keys().next().value
      if (id == null) {
        this.status.setState(
          { state: 'invite', code: room.joinCode, url: room.joinURL, qr: room.qrSVG },
          true,
        )
        return
      }
      this.player = id
      if (!room.players.get(id)?.connected) {
        away('dropped')
        return
      }
      if (this.status.getState().state !== 'paired') {
        this.status.setState({ state: 'paired' }, true)
        this.showPad()
      }
    }
    this.detach = [
      room.on('join', sync),
      room.on('reconnect', ({ playerId }) => {
        if (this.player === playerId) away('dropped')
      }),
      room.on('input', ({ playerId, input, recovered }) => {
        if (this.player === playerId && this.status.getState().state === 'paired') {
          this.read(input.buttons, recovered)
        }
      }),
      room.on('leave', ({ playerId }) => {
        if (this.player === playerId) away('dropped')
      }),
      room.on('removed', ({ playerId }) => {
        if (this.player === playerId) this.close('expired')
      }),
      room.on('event', ({ playerId, event }) => {
        if (this.player === playerId && event === 'controller-leave') this.close()
      }),
      room.on('error', ({ code }) => {
        if (code === 'room_expired' || code === 'room_closed') this.close('expired')
      }),
      room.session.on('disconnected', () => {
        if (room.session.reconnect) away('reconnecting')
        else this.close('failed')
      }),
      // 主机重连的 welcome 早于名单，等 state 到达后再恢复输入。
      room.session.on('state', sync),
    ]
    if (room.expires) {
      const ms = Date.parse(room.expires) - Date.now()
      if (Number.isFinite(ms)) {
        const timer = setTimeout(() => this.close('expired'), Math.max(0, ms))
        this.detach.push(() => clearTimeout(timer))
      }
    }
    sync()
  }

  close(state: 'idle' | 'failed' | 'expired' = 'idle') {
    this.attempt?.abort()
    this.attempt = undefined
    for (const off of this.detach) off()
    this.detach = []
    this.release()
    this.previous = []
    this.player = undefined
    const room = this.room
    this.room = undefined
    this.status.setState({ state }, true)
    room?.close()
  }
}

export const phones = phonesEnabled
  ? [new PhoneSeat(0, 'P1 YELLOW', '#ffcf42'), new PhoneSeat(1, 'P2 GREEN', '#9ed046')]
  : []
