import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'
import { api } from '../api/client'
import type { InstallState, SettingsData, SyncStatus, UpdateStatus } from '../api/types'
import type { CharacterMap } from '../lib/format'

export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: 60_000 })
}

export function useCharacters(): { map: CharacterMap; list: { id: number; name: string }[] } {
  const { data } = useMeta()
  return useMemo(() => {
    const chars = data?.characters ?? []
    const map: CharacterMap = new Map(chars.map((c) => [c.character_id, c]))
    const list = chars.map((c) => ({ id: c.character_id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name))
    return { map, list }
  }, [data])
}

export function useSeasons() {
  return useQuery({ queryKey: ['seasons'], queryFn: api.seasons, staleTime: 60_000 })
}

/**
 * The mutual friend list (friends-list spec). Asked for every time the Friends
 * screen opens - the backend answers from its 5-minute cache - and never in the
 * background: no focus or interval refetches, and new matches don't trigger one.
 */
export function useFriends() {
  return useQuery({
    queryKey: ['friends'],
    queryFn: () => api.friends(false),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}

/** Fetch the friend list from Buckler now, skipping the 5-minute cache. */
export function useRefreshFriends() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.friends(true),
    onSuccess: (data) => qc.setQueryData(['friends'], data),
  })
}

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: api.settings, staleTime: Infinity })
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Record<string, unknown>) => api.updateSettings(patch),
    onSuccess: (data) => qc.setQueryData<SettingsData>(['settings'], data),
  })
}

/** Persist a value into settings.filters[screen], debounced. */
export function usePersistedFilters<T>(screen: string, value: T, ready: boolean) {
  const update = useUpdateSettings()
  const first = useRef(true)
  const json = JSON.stringify(value)
  useEffect(() => {
    if (!ready) return
    if (first.current) {
      first.current = false
      return
    }
    const t = setTimeout(() => update.mutate({ filters: { [screen]: JSON.parse(json) } }), 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, ready, screen])
}

export function useUpdateStatus() {
  return useQuery({ queryKey: ['update'], queryFn: api.update, staleTime: Infinity })
}

/** Start (or retry) and cancel the in-app install; progress then arrives as update_progress events. */
export function useInstallUpdate() {
  const qc = useQueryClient()
  const onSuccess = (data: UpdateStatus) => qc.setQueryData<UpdateStatus>(['update'], data)
  const install = useMutation({ mutationFn: api.installUpdate, onSuccess })
  const cancel = useMutation({ mutationFn: api.cancelUpdate, onSuccess })
  return { install, cancel }
}

export function useSyncStatus() {
  return useQuery({ queryKey: ['sync'], queryFn: api.syncStatus, refetchInterval: 30_000 })
}

/** Subscribe to backend Server-Sent Events and keep queries fresh. */
export function useLiveEvents() {
  const qc = useQueryClient()
  useEffect(() => {
    let es: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    const connect = () => {
      es = new EventSource('/api/events')
      es.addEventListener('sync_status', (e) => {
        qc.setQueryData<SyncStatus>(['sync'], JSON.parse((e as MessageEvent).data))
      })
      es.addEventListener('update_status', (e) => {
        qc.setQueryData<UpdateStatus>(['update'], JSON.parse((e as MessageEvent).data))
      })
      es.addEventListener('update_progress', (e) => {
        const install = JSON.parse((e as MessageEvent).data) as InstallState
        qc.setQueryData<UpdateStatus>(['update'], (old) => (old ? { ...old, install } : old))
      })
      es.addEventListener('data_changed', () => {
        qc.invalidateQueries({ predicate: (q) => !['settings', 'sync', 'update', 'friends'].includes(String(q.queryKey[0])) })
      })
      es.addEventListener('settings_changed', () => qc.invalidateQueries({ queryKey: ['monitor'] }))
      es.onerror = () => {
        es?.close()
        retry = setTimeout(connect, 3000)
      }
    }
    connect()
    return () => {
      es?.close()
      if (retry) clearTimeout(retry)
    }
  }, [qc])
}
