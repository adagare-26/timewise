import { useState, useEffect, useRef, useCallback, useMemo } from "react"
import {
  Timer,
  Receipt,
  BarChart3,
  Settings,
  Plus,
  StopCircle,
  PauseCircle,
  Play,
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  Sun,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/* ───────── helpers ───────── */

function formatDuration(secs: number) {
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

function formatCost(cost: number, currency: string) {
  return (currency || "€") + cost.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDateTime(iso: string, timezone: string) {
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const d = new Date(iso)
  return (
    d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: tz }) +
    " · " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz })
  )
}

function formatShortDate(iso: string, timezone: string) {
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const d = new Date(iso)
  const now = new Date()
  const dStr = d.toLocaleDateString("en-GB", { timeZone: tz })
  const todayStr = now.toLocaleDateString("en-GB", { timeZone: tz })
  if (dStr === todayStr) return "Today"
  const yest = new Date(now.getTime() - 86400000)
  const yestStr = yest.toLocaleDateString("en-GB", { timeZone: tz })
  if (dStr === yestStr) return "Yesterday"
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz })
}

function formatMonth(iso: string, timezone: string) {
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const d = new Date(iso)
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: tz })
}

/* ───────── types ───────── */

interface Session {
  id: string
  title: string
  startTime: string
  duration: number
  rate: number
  cost: number
  status: string
}

interface Settings {
  currency: string
  defaultRate: number
  timezone: string
}

/* ───────── storage ───────── */

function generateDemoSessions(): Session[] {
  const now = new Date()
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15)
  return [
    { id: "s1", title: "Cloud Architecture Phase 1", startTime: new Date(now.getTime() - 86400000).toISOString(), duration: 5640, rate: 50, cost: 78.33, status: "completed" },
    { id: "s2", title: "API Integration Review", startTime: new Date(now.getTime() - 172800000).toISOString(), duration: 3720, rate: 50, cost: 51.67, status: "completed" },
    { id: "s3", title: "UI Component Library", startTime: new Date(now.getTime() - 259200000).toISOString(), duration: 7200, rate: 50, cost: 100, status: "completed" },
    { id: "s4", title: "Backend Service Migration", startTime: prevMonth.toISOString(), duration: 10800, rate: 50, cost: 150, status: "completed" },
    { id: "s5", title: "Security Audit Review", startTime: new Date(prevMonth.getTime() + 86400000).toISOString(), duration: 4500, rate: 50, cost: 62.5, status: "completed" },
    { id: "s6", title: "Database Optimization", startTime: new Date(prevMonth.getTime() + 172800000).toISOString(), duration: 6600, rate: 50, cost: 91.67, status: "completed" },
  ]
}

function loadSessions(): Session[] {
  try {
    const data = localStorage.getItem("timewise_sessions")
    return data ? JSON.parse(data) : generateDemoSessions()
  } catch {
    return generateDemoSessions()
  }
}

function saveSessions(s: Session[]) {
  localStorage.setItem("timewise_sessions", JSON.stringify(s))
}

function loadSettings(): Settings {
  try {
    const data = localStorage.getItem("timewise_settings")
    if (data) return JSON.parse(data)
  } catch {}
  return { currency: "€", defaultRate: 50, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }
}

function saveSettingsToStore(s: Settings) {
  localStorage.setItem("timewise_settings", JSON.stringify(s))
}

type View = "dashboard" | "tracker" | "history" | "detail" | "settings"

/* ───────── default state ───────── */

const DEFAULT_SETTINGS: Settings = {
  currency: "€",
  defaultRate: 50,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
}

/* ───────── App ───────── */

export default function App() {
  const [sessions, setSessions] = useState<Session[]>(loadSessions)
  const [seconds, setSeconds] = useState(0)
  const [sessionActive, setSessionActive] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [currentView, setCurrentView] = useState<View>("dashboard")
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [sessionName, setSessionName] = useState("")
  const [sessionRate, setSessionRate] = useState(50)
  const [showModal, setShowModal] = useState(false)
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const startTimer = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
  }, [])

  const stopTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!isPaused && sessionActive) startTimer()
    return () => stopTimer()
  }, [isPaused, sessionActive, startTimer, stopTimer])

  const handleEndSession = useCallback(() => {
    if (!sessionActive) return
    stopTimer()
    const newSession: Session = {
      id: "s" + Date.now(),
      title: sessionName,
      startTime: new Date().toISOString(),
      duration: seconds,
      rate: sessionRate,
      cost: (seconds / 3600) * sessionRate,
      status: "completed",
    }
    const updated = [newSession, ...sessions]
    setSessions(updated)
    saveSessions(updated)
    setSessionActive(false)
  }, [sessionActive, seconds, sessions, sessionName, sessionRate, stopTimer])

  const handlePause = useCallback(() => {
    if (isPaused) setIsPaused(false)
    else {
      setIsPaused(true)
      stopTimer()
    }
  }, [isPaused, stopTimer])

  const handleSaveSettings = useCallback((s: Settings) => {
    setSettings(s)
    saveSettingsToStore(s)
  }, [])

  const handleNewSession = useCallback(() => {
    setSessionName("")
    setSessionRate(settings.defaultRate)
    setShowModal(true)
  }, [settings.defaultRate])

  const handleStartSession = useCallback(
    (name: string, rate: number) => {
      setSessionName(name)
      setSessionRate(rate)
      setSeconds(0)
      setSessionActive(true)
      setIsPaused(false)
      startTimer()
      setShowModal(false)
      setCurrentView("tracker")
    },
    [startTimer],
  )

  const handleNavigate = useCallback((view: View) => {
    if (view === "history") setSelectedSessionId(null)
    setCurrentView(view)
  }, [])

  const handleSelectSession = useCallback((id: string) => {
    setSelectedSessionId(id)
    setCurrentView("detail")
  }, [])

  const selectedSession = selectedSessionId ? sessions.find((s) => s.id === selectedSessionId) ?? null : null

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      <TopAppBar />

      <main className="flex-1 pt-16 pb-24 px-4 flex flex-col items-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[150%] h-[150%] bg-gradient-to-tr from-primary/20 via-transparent to-accent/20 blur-3xl" />
        </div>

        <div className="z-10 w-full max-w-md" hidden={currentView !== "tracker"}>
          <TrackerView
            seconds={seconds}
            sessionName={sessionName}
            sessionRate={sessionRate}
            sessionActive={sessionActive}
            isPaused={isPaused}
            onEnd={handleEndSession}
            onPause={handlePause}
            currency={settings.currency}
          />
        </div>

        <div className="z-10 w-full max-w-md" hidden={currentView !== "history"}>
          <HistoryView sessions={sessions} onSelectSession={handleSelectSession} timezone={settings.timezone} currency={settings.currency} />
        </div>

        <div className="z-10 w-full max-w-md" hidden={currentView !== "detail"}>
          <DetailView session={selectedSession} onBack={() => handleNavigate("history")} currency={settings.currency} timezone={settings.timezone} />
        </div>

        <div className="z-10 w-full max-w-md" hidden={currentView !== "dashboard"}>
          <DashboardView
            sessions={sessions}
            onNewSession={handleNewSession}
            sessionActive={sessionActive}
            sessionName={sessionName}
            sessionRate={sessionRate}
            seconds={seconds}
            isPaused={isPaused}
            onEnd={handleEndSession}
            onNavigate={handleNavigate}
            currency={settings.currency}
            timezone={settings.timezone}
          />
        </div>

        <div className="z-10 w-full max-w-md" hidden={currentView !== "settings"}>
          <SettingsView settings={settings} onSave={handleSaveSettings} />
        </div>
      </main>

      <BottomNav currentView={currentView === "detail" ? "history" : currentView} onNavigate={handleNavigate} />

      <NewSessionDialog
        open={showModal}
        onOpenChange={setShowModal}
        defaultRate={settings.defaultRate}
        currency={settings.currency}
        onStart={handleStartSession}
      />
    </div>
  )
}

/* ───────── TopAppBar ───────── */

function TopAppBar() {
  return (
    <header className="fixed top-0 z-50 flex items-center justify-between px-4 h-11 w-full bg-background border-b border-border">
      <div className="flex items-center gap-2">
        <Sun className="size-5 text-primary" />
        <span className="text-lg font-bold tracking-tight text-primary">TimeWise</span>
      </div>
      <div className="size-8 rounded-full bg-muted overflow-hidden border border-border">
        <img
          alt="User"
          className="w-full h-full object-cover"
          src="https://lh3.googleusercontent.com/aida-public/AB6AXuCRsHyLUzwOlURT7RimoC-MLVIKCtdQFOk7RywlKT5NuUJ6jAXpDcvXGUUmYC7tcGywW3n6WCqbyooX02cS5yeC-nySL-AnQTl_ycEaAH-FZ26N_ICJQMyGBYLuqJhapaaHH3J9hDB41qY8Kcf85ywnp8zFzzD2R1V1VNI4tjXZPmSamYj3SsDgVj9P0zdQsyy1LhrAnQuZADVwakvyPzOc7onT09iWLT_JlzHDwN7VFGCd3wsK2suaAcp6meEaKAHuzToE4jFRCpw"
        />
      </div>
    </header>
  )
}

/* ───────── TrackerView ───────── */

function TrackerView({
  seconds,
  sessionName,
  sessionRate,
  sessionActive,
  isPaused,
  onEnd,
  onPause,
  currency,
}: {
  seconds: number
  sessionName: string
  sessionRate: number
  sessionActive: boolean
  isPaused: boolean
  onEnd: () => void
  onPause: () => void
  currency: string
}) {
  const timerDisplay = formatDuration(seconds)
  const cost = (seconds / 3600) * sessionRate

  return (
    <div className="flex flex-col items-center text-center space-y-10">
      <div className="space-y-3">
        <Badge variant={isPaused ? "secondary" : "default"}>
          <span className={`size-1.5 rounded-full mr-1.5 ${isPaused ? "bg-muted-foreground" : "bg-current"}`} />
          {isPaused ? "SESSION PAUSED" : "SESSION ACTIVE"}
        </Badge>
        <p className="text-muted-foreground">{sessionName || "Untitled Session"}</p>
      </div>

      <div className="relative py-8">
        <div
          className={`text-7xl md:text-8xl tracking-tight text-primary font-mono tabular-nums ${
            sessionActive ? "timer-active" : ""
          }`}
        >
          {timerDisplay}
        </div>
        <div className="absolute -bottom-2 left-0 right-0 h-8 bg-gradient-to-t from-background to-transparent opacity-50" />
      </div>

      <Card className="w-full">
        <CardContent className="flex flex-col items-center gap-1 py-6">
          <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Accrued Cost</p>
          <div className="flex items-baseline gap-1">
            <span className="text-lg text-muted-foreground">{currency}</span>
            <span className="text-3xl font-bold text-foreground tabular-nums">
              {cost.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="mt-3 w-full bg-muted h-1 rounded-full overflow-hidden">
            <div className="bg-primary h-full w-2/3 rounded-full" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground italic">
            Rate: {currency}
            {sessionRate.toFixed(2)} / hour
          </p>
        </CardContent>
      </Card>

      <div className="w-full flex gap-3">
        <Button variant="outline" size="lg" onClick={onPause} className="flex-1 h-14 text-base">
          {isPaused ? <Play className="size-5" /> : <PauseCircle className="size-5" />}
          {isPaused ? "Resume" : "Pause"}
        </Button>
        <Button
          variant={sessionActive ? "default" : "secondary"}
          size="lg"
          onClick={onEnd}
          disabled={!sessionActive}
          className="flex-[2] h-14 text-base"
        >
          {sessionActive ? (
            <>
              <StopCircle className="size-5" /> End Work Session
            </>
          ) : (
            <>
              <CheckCircle2 className="size-5" /> Session Saved
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

/* ───────── HistoryView ───────── */

function HistoryView({
  sessions,
  onSelectSession,
  timezone,
  currency,
}: {
  sessions: Session[]
  onSelectSession: (id: string) => void
  timezone: string
  currency: string
}) {
  const sorted = useMemo(() => [...sessions].sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()), [sessions])

  if (!sessions.length) {
    return (
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="w-full flex items-center gap-2 px-1">
          <Receipt className="size-5 text-primary" />
          <h2 className="text-lg font-semibold">Session History</h2>
        </div>
        <p className="text-muted-foreground py-8">No sessions recorded yet.</p>
      </div>
    )
  }

  let lastDate = ""
  const items: React.ReactNode[] = []
  sorted.forEach((s) => {
    const dateLabel = formatShortDate(s.startTime, timezone)
    if (dateLabel !== lastDate) {
      if (lastDate) items.push(<div key={`sep-${dateLabel}`} className="h-px bg-border my-2" />)
      items.push(
        <p key={`hdr-${dateLabel}`} className="text-xs text-muted-foreground uppercase tracking-widest text-left px-1 pb-1 font-medium">
          {dateLabel}
        </p>,
      )
      lastDate = dateLabel
    }
    items.push(
      <Card
        key={s.id}
        className="cursor-pointer active:scale-[0.98] transition-transform"
        onClick={() => onSelectSession(s.id)}
      >
        <CardContent className="flex items-center gap-3 py-3 px-4">
          <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <CheckCircle2 className="size-5 text-primary" />
          </div>
          <div className="flex-1 text-left min-w-0">
            <p className="text-sm text-foreground truncate font-medium">{s.title}</p>
            <p className="text-xs text-muted-foreground">
              {formatDuration(s.duration)} &middot; {formatCost(s.cost, currency)}
            </p>
          </div>
          <ChevronRight className="size-4 text-muted-foreground shrink-0" />
        </CardContent>
      </Card>,
    )
  })

  return (
    <div className="flex flex-col items-center text-center space-y-4">
      <div className="w-full flex items-center gap-2 px-1">
        <Receipt className="size-5 text-primary" />
        <h2 className="text-lg font-semibold">Session History</h2>
      </div>
      <div className="w-full space-y-2">{items}</div>
    </div>
  )
}

/* ───────── DetailView ───────── */

function DetailView({
  session,
  onBack,
  currency,
  timezone,
}: {
  session: Session | null
  onBack: () => void
  currency: string
  timezone: string
}) {
  if (!session) return null
  return (
    <div className="flex flex-col items-center text-center space-y-6">
      <div className="w-full flex items-center">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="size-4 mr-1" /> Back
        </Button>
      </div>
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{session.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-px bg-border" />
          <div className="grid grid-cols-2 gap-4">
            <div className="text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Duration</p>
              <p className="text-sm font-semibold tabular-nums mt-0.5">{formatDuration(session.duration)}</p>
            </div>
            <div className="text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Cost</p>
              <p className="text-base font-semibold text-primary mt-0.5">{formatCost(session.cost, currency)}</p>
            </div>
            <div className="text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Rate</p>
              <p className="text-sm mt-0.5">
                {currency}
                {session.rate.toFixed(2)} / hour
              </p>
            </div>
            <div className="text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Status</p>
              <p className="text-sm mt-0.5 capitalize">{session.status}</p>
            </div>
          </div>
          <div className="h-px bg-border" />
          <div className="text-left">
            <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Time Period</p>
            <p className="text-sm mt-0.5">{formatDateTime(session.startTime, timezone)}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

/* ───────── DashboardView ───────── */

function DashboardView({
  sessions,
  onNewSession,
  sessionActive,
  sessionName,
  sessionRate,
  seconds,
  isPaused,
  onEnd,
  onNavigate,
  currency,
  timezone,
}: {
  sessions: Session[]
  onNewSession: () => void
  sessionActive: boolean
  sessionName: string
  sessionRate: number
  seconds: number
  isPaused: boolean
  onEnd: () => void
  onNavigate: (v: View) => void
  currency: string
  timezone: string
}) {
  const cost = (seconds / 3600) * sessionRate

  const currentSessionCard = sessionActive ? (
    <Card
      className="border-primary/40 cursor-pointer active:scale-[0.99] transition-transform"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-end-btn]")) return
        onNavigate("tracker")
      }}
    >
      <CardContent className="space-y-3 py-5 px-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant={isPaused ? "secondary" : "default"}>
              <span className={`size-1.5 rounded-full mr-1.5 ${isPaused ? "bg-muted-foreground" : "bg-current"}`} />
              {isPaused ? "PAUSED" : "LIVE"}
            </Badge>
            <span className="text-xs text-muted-foreground font-medium">Current Session</span>
          </div>
          <ChevronRight className="size-4 text-primary" />
        </div>
        <p className="text-base font-semibold">{sessionName}</p>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Elapsed</p>
            <p className="text-2xl tracking-tight text-primary font-mono tabular-nums mt-0.5">
              {formatDuration(seconds)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Cost</p>
            <p className="text-xl font-bold text-primary mt-0.5">{formatCost(cost, currency)}</p>
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <p className="text-xs text-muted-foreground">
            {currency}
            {sessionRate.toFixed(2)} / hour
          </p>
          <Button
            data-end-btn
            variant="destructive"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              onEnd()
            }}
          >
            <StopCircle className="size-4 mr-1" /> End
          </Button>
        </div>
      </CardContent>
    </Card>
  ) : null

  if (!sessions.length) {
    return (
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="w-full flex items-center gap-2 px-1">
          <BarChart3 className="size-5 text-primary" />
          <h2 className="text-lg font-semibold">Dashboard</h2>
        </div>
        {currentSessionCard}
        <p className="text-muted-foreground py-8">No data yet.</p>
        <FAB onClick={onNewSession} />
      </div>
    )
  }

  const totalSessions = sessions.length
  const totalSeconds = sessions.reduce((sum, s) => sum + s.duration, 0)
  const totalCost = sessions.reduce((sum, s) => sum + s.cost, 0)
  const avgDuration = Math.round(totalSeconds / totalSessions)
  const avgCost = totalCost / totalSessions

  const monthly: Record<string, { sessions: number; seconds: number; cost: number; label: string }> = {}
  sessions.forEach((s) => {
    const key = s.startTime.slice(0, 7)
    if (!monthly[key]) monthly[key] = { sessions: 0, seconds: 0, cost: 0, label: formatMonth(s.startTime, timezone) }
    monthly[key].sessions++
    monthly[key].seconds += s.duration
    monthly[key].cost += s.cost
  })
  const months = Object.keys(monthly).sort().reverse()

  return (
    <div className="flex flex-col items-center text-center space-y-4">
      <div className="w-full flex items-center gap-2 px-1">
        <BarChart3 className="size-5 text-primary" />
        <h2 className="text-lg font-semibold">Dashboard</h2>
      </div>
      {currentSessionCard}
      <div className="w-full space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Card size="sm">
            <CardContent className="py-3 px-4 text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Sessions</p>
              <p className="text-xl font-bold mt-0.5">{totalSessions}</p>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="py-3 px-4 text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Total Time</p>
              <p className="text-xl font-bold mt-0.5 font-mono tabular-nums">{formatDuration(totalSeconds)}</p>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="py-3 px-4 text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Total Cost</p>
              <p className="text-xl font-bold text-primary mt-0.5">{formatCost(totalCost, currency)}</p>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="py-3 px-4 text-left">
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">Avg / Session</p>
              <p className="text-base font-bold mt-0.5 font-mono tabular-nums">{formatDuration(avgDuration)}</p>
              <p className="text-xs text-primary font-medium">{formatCost(avgCost, currency)}</p>
            </CardContent>
          </Card>
        </div>

        {months.map((m) => {
          const data = monthly[m]
          return (
            <Card key={m}>
              <CardContent className="py-4 px-5 text-left">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-semibold">{data.label}</p>
                  <span className="text-xs text-muted-foreground">
                    {data.sessions} session{data.sessions !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-mono tabular-nums">{formatDuration(data.seconds)}</span>
                  <span className="text-base font-bold text-primary">{formatCost(data.cost, currency)}</span>
                </div>
                <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden">
                  <div className="bg-primary h-full rounded-full" style={{ width: `${(data.cost / totalCost) * 100}%` }} />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <FAB onClick={onNewSession} />
    </div>
  )
}

/* ───────── FAB ───────── */

function FAB({ onClick }: { onClick: () => void }) {
  return (
    <Button onClick={onClick} size="icon" className="fixed bottom-24 right-5 z-50 size-14 rounded-full shadow-lg shadow-primary/30">
      <Plus className="size-6" />
    </Button>
  )
}

/* ───────── BottomNav ───────── */

const NAV_ITEMS: { id: View; icon: React.ElementType; label: string }[] = [
  { id: "dashboard", icon: BarChart3, label: "Dashboard" },
  { id: "tracker", icon: Timer, label: "Tracker" },
  { id: "history", icon: Receipt, label: "History" },
  { id: "settings", icon: Settings, label: "Settings" },
]

function BottomNav({ currentView, onNavigate }: { currentView: View; onNavigate: (v: View) => void }) {
  return (
    <nav className="fixed bottom-0 w-full z-50 flex justify-around items-center px-4 py-2 bg-background border-t border-border">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        const isActive = currentView === item.id
        return (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`flex flex-col items-center justify-center rounded-full px-4 py-1 active:scale-90 transition-all ${
              isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <Icon className="size-5" />
            <span className="text-[10px] font-medium mt-0.5">{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

/* ───────── NewSessionDialog ───────── */

function NewSessionDialog({
  open,
  onOpenChange,
  defaultRate,
  currency,
  onStart,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  defaultRate: number
  currency: string
  onStart: (name: string, rate: number) => void
}) {
  const [name, setName] = useState("")
  const [rate, setRate] = useState(defaultRate.toString())

  useEffect(() => {
    if (open) {
      setName("")
      setRate(defaultRate.toString())
    }
  }, [open, defaultRate])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const r = parseFloat(rate)
    if (!name.trim() || isNaN(r) || r <= 0) return
    onStart(name.trim(), r)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>New Session</DialogTitle>
            <DialogDescription>Set the session details to begin tracking.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-xs text-muted-foreground font-medium">Session Name</label>
              <Input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Frontend Development"
                autoFocus
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-medium">
                Hourly Rate ({currency})
              </label>
              <Input
                type="number"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                min="1"
                step="0.50"
                placeholder={defaultRate.toString()}
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter showCloseButton>
            <Button type="submit">Start Session</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ───────── SettingsView ───────── */

function SettingsView({
  settings,
  onSave,
}: {
  settings: Settings
  onSave: (s: Settings) => void
}) {
  const [currency, setCurrency] = useState(settings.currency)
  const [defaultRate, setDefaultRate] = useState(settings.defaultRate.toString())
  const [timezone, setTimezone] = useState(settings.timezone)
  const [saved, setSaved] = useState(false)

  const allTzs = useMemo(() => {
    const tzs = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []
    if (!tzs.length) {
      return ["UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London", "Europe/Paris", "Europe/Berlin", "Asia/Tokyo", "Asia/Shanghai", "Australia/Sydney"]
    }
    return tzs
  }, [])

  const handleSave = () => {
    const r = parseFloat(defaultRate)
    if (isNaN(r) || r <= 0) return
    onSave({ currency, defaultRate: r, timezone })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="flex flex-col items-center text-center space-y-4">
      <div className="w-full flex items-center gap-2 px-1">
        <Settings className="size-5 text-primary" />
        <h2 className="text-lg font-semibold">Settings</h2>
      </div>

      <Card className="w-full">
        <CardContent className="space-y-4 py-5 px-5">
          <div className="text-left">
            <label className="text-xs text-muted-foreground font-medium">Currency</label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger className="mt-1 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="€">€ EUR</SelectItem>
                <SelectItem value="$">$ USD</SelectItem>
                <SelectItem value="£">£ GBP</SelectItem>
                <SelectItem value="¥">¥ JPY</SelectItem>
                <SelectItem value="C$">C$ CAD</SelectItem>
                <SelectItem value="A$">A$ AUD</SelectItem>
                <SelectItem value="CHF">CHF</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="text-left">
            <label className="text-xs text-muted-foreground font-medium">Default Hourly Rate</label>
            <Input
              type="number"
              value={defaultRate}
              onChange={(e) => setDefaultRate(e.target.value)}
              min="1"
              step="0.50"
              className="mt-1"
            />
          </div>

          <div className="text-left">
            <label className="text-xs text-muted-foreground font-medium">Timezone</label>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger className="mt-1 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allTzs.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Button onClick={handleSave} className="w-full h-12 text-base">
        Save Settings
      </Button>

      {saved && <p className="text-sm text-green-600 font-medium">Settings saved.</p>}
    </div>
  )
}
