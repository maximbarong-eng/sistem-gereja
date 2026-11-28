'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import Link from 'next/link';
import {
  CheckCheck,
  FileText,
  Loader2,
  MessageCircle,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/format';
import { roleLabel } from '@/lib/permissions';
import type { ChatMessage, ChatParticipant, ChatThread, ChurchUser } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useToast } from '@/context/ToastContext';
import {
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Skeleton,
  SkeletonTable,
} from '@/components/ui';

type ThreadRow = ChatThread & { updated_at?: string | null };
type ParticipantRow = ChatParticipant;
type RecentMessage = Pick<
  ChatMessage,
  'id' | 'thread_id' | 'sender_id' | 'created_at' | 'body' | 'attachment_name'
>;

type ChatKind = 'private' | 'group' | 'service';

const THREAD_COLUMNS =
  'id, church_id, title, subject, kind, thread_type, is_active, created_at, updated_at';
const MESSAGE_COLUMNS =
  'id, church_id, thread_id, sender_id, body, attachment_path, attachment_name, created_at';
const BUCKET = 'church-documents';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

function uniqueId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function kindLabel(kind: string) {
  if (kind === 'group') return 'Grup';
  if (kind === 'service') return 'Layanan';
  return 'Pribadi';
}

function isImage(name?: string | null) {
  return /\.(png|jpe?g|webp)$/i.test(name ?? '');
}

export default function ChatPage() {
  const { user, loading: authLoading } = useAuth();
  const { activeChurch, activeChurchId } = useChurch();
  const { isMember, loading: membershipLoading } = useChurchMembership();
  const toast = useToast();

  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [myParticipants, setMyParticipants] = useState<ParticipantRow[]>([]);
  const [team, setTeam] = useState<ChurchUser[]>([]);
  const [recentMessages, setRecentMessages] = useState<RecentMessage[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [marking, setMarking] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});

  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<ChatKind>('private');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedThread = threads.find((thread) => thread.id === selectedThreadId) ?? null;
  const lastReadMap = useMemo(
    () => new Map(myParticipants.map((item) => [item.thread_id, item.last_read_at ?? null])),
    [myParticipants],
  );
  const unreadCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const message of recentMessages) {
      if (message.sender_id === user?.id) continue;
      const lastRead = lastReadMap.get(message.thread_id);
      if (!lastRead || message.created_at > lastRead) {
        counts.set(message.thread_id, (counts.get(message.thread_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [recentMessages, lastReadMap, user?.id]);
  const senderNames = useMemo(() => {
    const names = new Map(team.map((member) => [member.user_id, member.full_name || member.email]));
    if (user) names.set(user.id, 'Anda');
    return names;
  }, [team, user]);

  const loadThreads = useCallback(async () => {
    if (!user || !activeChurchId) {
      setThreads([]);
      setMyParticipants([]);
      setRecentMessages([]);
      return;
    }

    setLoadingThreads(true);
    setLoadError(null);

    const participantsResult = await supabase
      .from('chat_participants')
      .select('thread_id, user_id, role_in_thread, last_read_at, is_muted, is_blocked, joined_at')
      .eq('user_id', user.id);

    if (participantsResult.error) {
      setLoadError(participantsResult.error.message);
      setLoadingThreads(false);
      return;
    }

    const participants = (participantsResult.data ?? []) as ParticipantRow[];
    setMyParticipants(participants);
    const threadIds = participants.map((item) => item.thread_id);

    if (threadIds.length === 0) {
      setThreads([]);
      setRecentMessages([]);
      setLoadingThreads(false);
      return;
    }

    const [threadsResult, recentResult] = await Promise.all([
      supabase
        .from('chat_threads')
        .select(THREAD_COLUMNS)
        .eq('church_id', activeChurchId)
        .in('id', threadIds)
        .order('updated_at', { ascending: false }),
      supabase
        .from('chat_messages')
        .select('id, thread_id, sender_id, created_at, body, attachment_name')
        .in('thread_id', threadIds)
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    if (threadsResult.error) {
      setLoadError(threadsResult.error.message);
      setLoadingThreads(false);
      return;
    }

    setThreads(
      ((threadsResult.data ?? []) as ThreadRow[]).filter((thread) => thread.is_active !== false),
    );
    setRecentMessages((recentResult.data ?? []) as RecentMessage[]);
    setLoadingThreads(false);
  }, [user, activeChurchId]);

  const loadMessages = useCallback(async (threadId: string) => {
    setLoadingMessages(true);
    const { data, error } = await supabase
      .from('chat_messages')
      .select(MESSAGE_COLUMNS)
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true })
      .limit(300);

    if (error) {
      toast.error(error.message);
      setMessages([]);
    } else {
      setMessages((data ?? []) as ChatMessage[]);
    }
    setLoadingMessages(false);
  }, [toast]);

  const markRead = useCallback(async (threadId: string) => {
    if (!user) return;
    setMarking(true);
    const { error } = await supabase.rpc('mark_chat_read', { p_thread_id: threadId });
    setMarking(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    const now = new Date().toISOString();
    setMyParticipants((current) =>
      current.map((item) => (item.thread_id === threadId ? { ...item, last_read_at: now } : item)),
    );
  }, [user, toast]);

  useEffect(() => {
    let active = true;
    if (!user || !activeChurchId) {
      queueMicrotask(() => setTeam([]));
      return;
    }
    void supabase
      .rpc('list_church_chat_users', { p_church_id: activeChurchId })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setTeam([]);
          return;
        }
        const rows = (data ?? []) as ChurchUser[];
        setTeam(
          rows.map((item) => ({
            ...item,
            email: item.email ?? '',
            full_name: item.full_name ?? '',
          })),
        );
      });
    return () => {
      active = false;
    };
  }, [user, activeChurchId]);

  useEffect(() => {
    queueMicrotask(() => void loadThreads());
  }, [loadThreads]);

  useEffect(() => {
    queueMicrotask(() => {
      if (threads.length === 0) {
        setSelectedThreadId(null);
        return;
      }
      setSelectedThreadId((current) =>
        current && threads.some((thread) => thread.id === current) ? current : threads[0].id,
      );
    });
  }, [threads]);

  useEffect(() => {
    queueMicrotask(() => {
      if (!selectedThreadId) {
        setMessages([]);
        return;
      }
      void loadMessages(selectedThreadId);
    });
  }, [selectedThreadId, loadMessages]);

  useEffect(() => {
    if (selectedThreadId && !loadingMessages) {
      queueMicrotask(() => void markRead(selectedThreadId));
    }
    // Dipanggil sekali setiap percakapan dibuka, bukan setiap pesan berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThreadId, loadingMessages]);

  useEffect(() => {
    if (!selectedThreadId || !activeChurchId) return;
    let active = true;
    const channel = supabase
      .channel(`chat-messages:${selectedThreadId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
          filter: `thread_id=eq.${selectedThreadId}`,
        },
        (payload) => {
          if (!active) return;
          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setMessages((current) => current.filter((message) => message.id !== deletedId));
              setRecentMessages((current) => current.filter((message) => message.id !== deletedId));
            }
            return;
          }
          const incoming = payload.new as ChatMessage;
          if (!incoming?.id) return;
          setMessages((current) =>
            current.some((message) => message.id === incoming.id)
              ? current
              : [...current, incoming].sort((a, b) => a.created_at.localeCompare(b.created_at)),
          );
          setRecentMessages((current) =>
            current.some((message) => message.id === incoming.id)
              ? current
              : [incoming, ...current].slice(0, 500),
          );
          if (incoming.sender_id !== user?.id) void markRead(selectedThreadId);
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [selectedThreadId, activeChurchId, user?.id, markRead]);

  useEffect(() => {
    if (!user || !activeChurchId) return;
    const channel = supabase
      .channel(`chat-participants:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_participants',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void loadThreads();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, activeChurchId, loadThreads]);

  useEffect(() => {
    const paths = Array.from(
      new Set(messages.map((message) => message.attachment_path).filter((path): path is string => Boolean(path))),
    ).filter((path) => !attachmentUrls[path]);
    if (paths.length === 0) return;

    let active = true;
    void Promise.all(
      paths.map(async (path) => {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
        return [path, error ? null : data?.signedUrl ?? null] as const;
      }),
    ).then((entries) => {
      if (!active) return;
      const signed = Object.fromEntries(
        entries.filter((entry): entry is readonly [string, string] => Boolean(entry[1])),
      );
      if (Object.keys(signed).length > 0) {
        setAttachmentUrls((current) => ({ ...current, ...signed }));
      }
    });
    return () => {
      active = false;
    };
  }, [messages, attachmentUrls]);

  useEffect(() => {
    const container = scrollRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages.length, selectedThreadId]);

  function clearAttachment() {
    setAttachment(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Lampiran harus berupa PNG, JPG, WebP, atau PDF.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error('Ukuran lampiran maksimal 10 MB.');
      event.target.value = '';
      return;
    }
    setAttachment(file);
  }

  async function sendMessage() {
    if (!selectedThreadId || !activeChurchId || !user) return;
    const body = draft.trim();
    if (!body && !attachment) {
      toast.error('Tulis pesan atau lampirkan berkas terlebih dahulu.');
      return;
    }

    setSending(true);
    let attachmentPath: string | null = null;

    if (attachment) {
      const rawExtension = attachment.name.split('.').pop()?.toLowerCase() ?? '';
      const extension = /^[a-z0-9]{1,5}$/.test(rawExtension) ? rawExtension : 'bin';
      const path = `${activeChurchId}/${user.id}/chat/${selectedThreadId}/${Date.now()}-${uniqueId()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, attachment, { contentType: attachment.type, upsert: false });

      if (uploadError) {
        toast.error(uploadError.message);
        setSending(false);
        return;
      }
      attachmentPath = path;
    }

    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        church_id: activeChurchId,
        thread_id: selectedThreadId,
        sender_id: user.id,
        body: body || null,
        attachment_path: attachmentPath,
        attachment_name: attachmentPath ? attachment?.name ?? 'Lampiran' : null,
      })
      .select(MESSAGE_COLUMNS)
      .single();

    setSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }

    const saved = data as ChatMessage;
    setMessages((current) =>
      current.some((message) => message.id === saved.id) ? current : [...current, saved],
    );
    setRecentMessages((current) =>
      current.some((message) => message.id === saved.id) ? current : [saved, ...current].slice(0, 500),
    );
    setDraft('');
    clearAttachment();
    void markRead(selectedThreadId);
  }

  function handleComposerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function openNewThread() {
    setNewKind(team.length === 0 ? 'service' : 'private');
    setParticipantIds([]);
    setNewTitle('');
    setNewOpen(true);
  }

  async function handleCreateThread(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!activeChurchId || !title) {
      toast.error('Judul percakapan wajib diisi.');
      return;
    }
    if (newKind !== 'service' && participantIds.length === 0) {
      toast.error('Pilih minimal satu peserta untuk percakapan ini.');
      return;
    }

    setCreating(true);
    const { data, error } = await supabase.rpc('create_chat_thread', {
      p_church_id: activeChurchId,
      p_title: title,
      p_kind: newKind,
      p_participants: participantIds,
    });
    setCreating(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    const threadId = data as string;
    toast.success('Percakapan baru dibuat.');
    setNewOpen(false);
    setNewTitle('');
    setParticipantIds([]);
    await loadThreads();
    if (threadId) setSelectedThreadId(threadId);
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader title="Live Chat" description="Percakapan realtime untuk seluruh anggota gereja." />
        <Card title="Perlu login">
          <p className="text-sm text-muted">
            Silakan <Link href="/login" className="font-semibold text-navy underline">masuk</Link> untuk
            melihat dan mengikuti percakapan.
          </p>
        </Card>
      </div>
    );
  }

  if (authLoading || membershipLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Live Chat" description="Menyiapkan percakapan gereja..." />
        <SkeletonTable rows={4} />
      </div>
    );
  }

  if (!isMember) {
    return (
      <div className="space-y-6">
        <PageHeader title="Live Chat" description="Percakapan realtime untuk seluruh anggota gereja." />
        <Card title="Belum terdaftar di gereja ini">
          <p className="text-sm text-muted">
            Gabung ke gereja aktif terlebih dahulu untuk mengikuti percakapan. Gunakan kode undangan
            dari owner/pendeta/pengurus pada halaman <Link href="/login" className="font-semibold text-navy underline">masuk</Link>.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Chat"
        description={`Percakapan realtime ${activeChurch ? `di ${activeChurch.name}` : 'gereja aktif'}. Pesan tersimpan per tenant.`}
        actions={
          <>
            <button
              type="button"
              className="app-btn app-btn-ghost"
              onClick={() => void loadThreads()}
              disabled={loadingThreads}
            >
              <RefreshCw className={`h-4 w-4 ${loadingThreads ? 'animate-spin' : ''}`} /> Muat ulang
            </button>
            <button type="button" className="app-btn app-btn-primary" onClick={openNewThread}>
              <Plus className="h-4 w-4" /> Percakapan baru
            </button>
          </>
        }
      />

      {loadError && (
        <div className="app-card border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
          Gagal memuat percakapan: {loadError}{' '}
          <button type="button" className="font-semibold underline" onClick={() => void loadThreads()}>
            Coba lagi
          </button>
        </div>
      )}

      {loadingThreads && threads.length === 0 ? (
        <SkeletonTable rows={4} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
          <section className="app-card flex max-h-[70vh] flex-col overflow-hidden">
            <div className="border-b border-line px-4 py-4">
              <h2 className="text-sm font-bold">Percakapan</h2>
              <p className="mt-0.5 text-xs text-muted">{threads.length} percakapan diikuti</p>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {threads.length === 0 ? (
                <div className="px-3 py-8 text-center">
                  <MessageCircle className="mx-auto h-6 w-6 text-muted" />
                  <p className="mt-2 text-xs text-muted">Belum ada percakapan.</p>
                  <button
                    type="button"
                    className="app-btn app-btn-ghost mt-3"
                    onClick={openNewThread}
                  >
                    <Plus className="h-3.5 w-3.5" /> Mulai percakapan
                  </button>
                </div>
              ) : (
                <ul className="space-y-1">
                  {threads.map((thread) => {
                    const preview = recentMessages.find((message) => message.thread_id === thread.id);
                    const unread = unreadCounts.get(thread.id) ?? 0;
                    return (
                      <li key={thread.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedThreadId(thread.id)}
                          className={`flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                            thread.id === selectedThreadId
                              ? 'bg-navy/10 dark:bg-navy/20'
                              : 'hover:bg-surface-muted'
                          }`}
                        >
                          <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-xs font-semibold text-navy">
                                {thread.title || thread.subject || 'Percakapan'}
                              </span>
                              {unread > 0 && (
                                <span className="rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {unread}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-muted">
                              {kindLabel(thread.kind)} · {formatDateTime(thread.updated_at ?? thread.created_at)}
                            </span>
                            {preview && (
                              <span className="mt-1 block truncate text-[10px] text-muted">
                                {preview.sender_id === user.id
                                  ? 'Anda: '
                                  : `${senderNames.get(preview.sender_id) ?? 'Pengguna'}: `}
                                {preview.body || preview.attachment_name || '(lampiran)'}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="app-card flex min-h-[520px] flex-col overflow-hidden">
            {!selectedThread ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  icon={MessageCircle}
                  title="Pilih percakapan"
                  description="Pilih percakapan di daftar atau buat percakapan baru untuk mulai mengirim pesan."
                />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
                  <div>
                    <h2 className="text-sm font-bold">{selectedThread.title || 'Percakapan'}</h2>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {kindLabel(selectedThread.kind)} · dibuat {formatDateTime(selectedThread.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="app-btn app-btn-ghost px-2.5 py-1.5 text-[11px]"
                    disabled={marking || (unreadCounts.get(selectedThread.id) ?? 0) === 0}
                    onClick={() => void markRead(selectedThread.id)}
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Tandai dibaca
                  </button>
                </div>

                <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4 sm:px-5">
                  {loadingMessages ? (
                    <div className="space-y-3">
                      <Skeleton className="h-12 w-2/3 rounded-xl" />
                      <Skeleton className="ml-auto h-12 w-1/2 rounded-xl" />
                      <Skeleton className="h-12 w-3/5 rounded-xl" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center">
                      <MessageCircle className="mx-auto h-7 w-7 text-muted" />
                      <p className="mt-2 text-sm font-semibold">Belum ada pesan</p>
                      <p className="mt-1 text-xs text-muted">Kirim pesan pertama ke percakapan ini.</p>
                    </div>
                  ) : (
                    messages.map((message) => {
                      const own = message.sender_id === user.id;
                      const signedUrl = message.attachment_path
                        ? attachmentUrls[message.attachment_path]
                        : undefined;
                      return (
                        <div key={message.id} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
                              own
                                ? 'bg-navy text-white'
                                : 'border border-line bg-surface text-foreground'
                            }`}
                          >
                            <div className={`mb-1 flex items-center gap-2 text-[10px] ${own ? 'text-white/70' : 'text-muted'}`}>
                              <span className="font-semibold">
                                {senderNames.get(message.sender_id) ?? 'Pengguna'}
                              </span>
                              <span>{formatDateTime(message.created_at)}</span>
                            </div>
                            {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
                            {message.attachment_path && (
                              <div className={`mt-2 ${own ? 'text-white' : ''}`}>
                                {signedUrl && isImage(message.attachment_name) && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={signedUrl}
                                    alt={message.attachment_name ?? 'Lampiran'}
                                    className="mb-2 max-h-48 w-full rounded-lg object-cover"
                                  />
                                )}
                                {signedUrl ? (
                                  <a
                                    href={signedUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                                      own ? 'border-white/40' : 'border-line'
                                    }`}
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    {message.attachment_name ?? 'Lampiran'}
                                  </a>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-xs opacity-70">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menyiapkan lampiran...
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleComposerSubmit} className="border-t border-line p-3 sm:p-4">
                  {attachment && (
                    <div className="mb-2 flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs">
                      <Paperclip className="h-3.5 w-3.5" />
                      <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                      <button type="button" onClick={clearAttachment} aria-label="Hapus lampiran">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="hidden"
                      onChange={handleAttachmentChange}
                    />
                    <button
                      type="button"
                      className="app-btn app-btn-ghost shrink-0 px-3"
                      onClick={() => fileRef.current?.click()}
                      aria-label="Lampirkan berkas"
                      title="Lampirkan gambar atau PDF (maks. 10 MB)"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleComposerKey}
                      rows={2}
                      placeholder="Tulis pesan... Enter untuk kirim, Shift+Enter untuk baris baru"
                      className="app-input resize-none"
                    />
                    <button
                      type="submit"
                      className="app-btn app-btn-primary shrink-0"
                      disabled={sending || (!draft.trim() && !attachment)}
                    >
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Kirim
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] text-muted">
                    Lampiran disimpan privat di folder gereja dan hanya bisa dibuka oleh peserta percakapan.
                  </p>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      <Modal open={newOpen} title="Buat percakapan baru" onClose={() => setNewOpen(false)}>
        <form className="space-y-4" onSubmit={handleCreateThread}>
          <Field label="Judul percakapan" required>
            <input
              className="app-input"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Contoh: Koordinasi ibadah minggu"
              required
            />
          </Field>
          <Field label="Jenis percakapan">
            <select
              className="app-input"
              value={newKind}
              onChange={(event) => setNewKind(event.target.value as ChatKind)}
            >
              <option value="group">Grup — beberapa anggota gereja</option>
              <option value="private">Pribadi — satu peserta terpilih</option>
              <option value="service">Layanan — otomatis mengikutsertakan staf gereja</option>
            </select>
          </Field>

          <div>
            <span className="app-label">Peserta</span>
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
              {team.filter((member) => member.user_id !== user.id).length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted">Tidak ada anggota gereja lain yang bisa dipilih.</p>
              ) : (
                team
                  .filter((member) => member.user_id !== user.id)
                  .map((member) => (
                    <label
                      key={member.user_id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-surface-muted"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={participantIds.includes(member.user_id)}
                        disabled={!member.is_active}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setParticipantIds((current) =>
                            checked
                              ? [...current, member.user_id]
                              : current.filter((id) => id !== member.user_id),
                          );
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{member.full_name || member.email}</span>
                        <span className="block truncate text-[10px] text-muted">
                          {[member.email, roleLabel(member.role)].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </label>
                  ))
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted">
              {newKind === 'service'
                ? 'Peserta opsional; owner/pendeta/pengurus aktif ditambahkan otomatis.'
                : 'Pilih minimal satu anggota gereja aktif.'}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="app-btn app-btn-ghost" onClick={() => setNewOpen(false)} disabled={creating}>
              Batal
            </button>
            <button type="submit" className="app-btn app-btn-primary" disabled={creating}>
              {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Buat percakapan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
