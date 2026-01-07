"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  Divider,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Progress,
  Spinner,
} from "@heroui/react";

type SakeItem = {
  name: string;
  style: string;
  brewery: string;
  region: string;
  price: string;
  size: string;
  serving: string;
  notes: string;
  confidence: number;
};

type SakeMenuResult = {
  store_name: string;
  menu_date: string;
  duplicates_removed: boolean;
  warnings: string[];
  items: SakeItem[];
};

type ScanSession = {
  id: string;
  createdAt: string;
  storeNameOverride: string;
  data: SakeMenuResult;
};

const STORAGE_KEY = "sakescope:last-session";
const MAX_IMAGES = 8;

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

const itemKey = (item: SakeItem) =>
  [item.name, item.style, item.size, item.price, item.serving]
    .map((value) => normalize(value))
    .join("|");

const dedupeItems = (items: SakeItem[]) => {
  const map = new Map<string, SakeItem>();
  for (const item of items) {
    const key = itemKey(item);
    if (!map.has(key)) {
      map.set(key, item);
    }
  }
  return Array.from(map.values());
};

const formatDateTime = (iso: string) => {
  try {
    return new Intl.DateTimeFormat("ja-JP", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch (error) {
    return iso;
  }
};

const formatServerError = (data: any) => {
  if (!data) return "読み取りに失敗しました";
  const base =
    typeof data?.error === "string" ? data.error : "読み取りに失敗しました";
  if (typeof data?.details === "string") {
    try {
      const parsed = JSON.parse(data.details);
      if (parsed?.error?.message) {
        return `${base}: ${parsed.error.message}`;
      }
    } catch (error) {
      // ignore parse errors
    }
    return `${base}: ${data.details}`;
  }
  return base;
};

export default function Home() {
  const [isOpen, setIsOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<{ file: File; url: string }[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<ScanSession | null>(null);
  const [storeName, setStoreName] = useState("");

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as ScanSession;
      setSession(parsed);
      setStoreName(parsed.storeNameOverride || "");
    } catch (error) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviews(next);
    return () => {
      next.forEach((entry) => URL.revokeObjectURL(entry.url));
    };
  }, [files]);

  const totalItems = session?.data.items.length ?? 0;
  const sortedItems = useMemo(() => {
    if (!session?.data.items) return [];
    return [...session.data.items].sort((a, b) => a.name.localeCompare(b.name, "ja"));
  }, [session]);

  const handleFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const current = new Map(
      files.map((file) => [
        `${file.name}-${file.size}-${file.lastModified}`,
        file,
      ]),
    );
    Array.from(incoming).forEach((file) => {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (!current.has(key)) {
        current.set(key, file);
      }
    });
    const merged = Array.from(current.values()).slice(0, MAX_IMAGES);
    setFiles(merged);
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleScan = async () => {
    if (files.length === 0 || isLoading) return;
    setIsLoading(true);
    setError(null);

    const formData = new FormData();
    files.forEach((file) => formData.append("images", file));

    try {
      const response = await fetch("/api/recognize", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(formatServerError(data));
      }

      const payload = await response.json();
      const data = payload.data as SakeMenuResult;
      const dedupedItems = dedupeItems(data.items || []);

      const nextSession: ScanSession = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        storeNameOverride: storeName.trim(),
        data: {
          ...data,
          items: dedupedItems,
        },
      };

      setSession(nextSession);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
      setFiles([]);
      setIsOpen(false);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("読み取りに失敗しました");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const openCamera = () => cameraInputRef.current?.click();
  const openGallery = () => galleryInputRef.current?.click();

  const displayStoreName =
    storeName.trim() || session?.data.store_name || "新規店舗";

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-[-8rem] h-64 w-64 rounded-full bg-[var(--mint)] opacity-70 blur-3xl" />
        <div className="pointer-events-none absolute top-40 right-[-6rem] h-72 w-72 rounded-full bg-[var(--sky)] opacity-70 blur-3xl" />
        <div className="pointer-events-none absolute bottom-10 left-1/3 h-56 w-56 rounded-full bg-[var(--peach)] opacity-70 blur-3xl" />

        <main className="relative mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-28 pt-6">
          <header className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="rounded-full border border-white/70 bg-white/70 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.3em] text-[#6b4c3a]">
                SakeScope
              </div>
              <div className="text-[11px] text-[#6b4c3a]/70">Photo Lab</div>
            </div>
            <h1 className="text-3xl font-semibold leading-[1.2] text-[#2b1b12]" style={{ fontFamily: "var(--font-heading)" }}>
              メニューの日本酒を、
              <br />
              手のひらにまとめる。
            </h1>
            <p className="text-sm leading-relaxed text-[#604337]">
              写真を撮るだけ。銘柄や特定名称を読み取り、居酒屋の席で一覧チェック。
            </p>
            <div className="flex items-center gap-3">
              <Button
                className="h-12 flex-1 rounded-full bg-[#ffb27a] text-base font-semibold text-[#2b1b12] shadow-[0_12px_30px_rgba(255,178,122,0.45)]"
                onPress={() => setIsOpen(true)}
              >
                新規店舗
              </Button>
              <Button
                variant="flat"
                className="h-12 rounded-full border border-[#ffb27a]/60 bg-white/70 text-[#2b1b12]"
                onPress={() => setIsOpen(true)}
              >
                写真追加
              </Button>
            </div>
          </header>

          <section className="mt-6 space-y-4">
            <Card className="rounded-3xl border border-white/70 bg-white/70 shadow-[0_18px_40px_rgba(255,182,138,0.2)] backdrop-blur">
              <CardHeader className="flex flex-col items-start gap-2">
                <div className="flex w-full items-center justify-between">
                  <div className="text-sm font-semibold text-[#2b1b12]">
                    {displayStoreName}
                  </div>
                  <Chip
                    className="border border-[#ffb27a]/40 bg-[#fff0e4] text-[10px] font-semibold text-[#8a4a1b]"
                    size="sm"
                  >
                    {session ? "保存済み" : "未保存"}
                  </Chip>
                </div>
                <div className="text-xs text-[#7c5b4a]">
                  {session
                    ? `${formatDateTime(session.createdAt)} に保存`
                    : "まだスキャンがありません"}
                </div>
              </CardHeader>
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#7c5b4a]">検出件数</span>
                  <span className="text-xl font-semibold text-[#2b1b12]">
                    {totalItems}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Chip className="bg-[#e9f8ef] text-xs text-[#2e6b3a]">
                    重複除去 {session?.data.duplicates_removed ? "済" : "未"}
                  </Chip>
                  <Chip className="bg-[#fff1f4] text-xs text-[#8a3044]">
                    ローカル保存
                  </Chip>
                  <Chip className="bg-[#eef4ff] text-xs text-[#2f4d8a]">
                    複数枚対応
                  </Chip>
                </div>
                {isLoading && (
                  <div className="space-y-2">
                    <Progress
                      size="sm"
                      value={70}
                      className="w-full"
                      classNames={{ indicator: "bg-[#ffb27a]" }}
                      aria-label="読み取り進捗"
                    />
                    <div className="flex items-center gap-2 text-xs text-[#7c5b4a]">
                      <Spinner size="sm" color="warning" />
                      写真から日本酒を読み取り中…
                    </div>
                  </div>
                )}
                {error && (
                  <div className="rounded-2xl border border-[#ffd2c2] bg-[#fff4ef] px-3 py-2 text-xs text-[#b44524]">
                    {error}
                  </div>
                )}
                {!session && !isLoading && (
                  <div className="rounded-2xl border border-white/60 bg-white/60 px-3 py-3 text-xs leading-relaxed text-[#7c5b4a]">
                    「新規店舗」から写真を撮って送信すると、ここに日本酒一覧が表示されます。
                  </div>
                )}
              </CardBody>
            </Card>

            {session?.data.warnings?.length ? (
              <Card className="rounded-2xl border border-[#ffe6d8] bg-[#fff7f2]">
                <CardHeader className="text-sm font-semibold text-[#9a4b2e]">
                  読み取りメモ
                </CardHeader>
                <CardBody className="space-y-1 text-xs text-[#8a5a46]">
                  {session.data.warnings.map((note, idx) => (
                    <div key={`${note}-${idx}`}>• {note}</div>
                  ))}
                </CardBody>
              </Card>
            ) : null}

            <div className="space-y-3">
              {sortedItems.length === 0 && session ? (
                <Card className="rounded-3xl border border-dashed border-[#ffcfb0] bg-white/50">
                  <CardBody className="text-sm text-[#8a5a46]">
                    日本酒が見つからなかったか、メニュー表が読み取れませんでした。
                  </CardBody>
                </Card>
              ) : null}
              {sortedItems.map((item, index) => (
                <Card
                  key={`${itemKey(item)}-${index}`}
                  className="rounded-3xl border border-white/80 bg-white/80 shadow-[0_10px_24px_rgba(255,182,138,0.15)]"
                >
                  <CardHeader className="flex flex-col items-start gap-2">
                    <div className="text-lg font-semibold text-[#2b1b12]">
                      {item.name || "銘柄不明"}
                    </div>
                    {item.style ? (
                      <Chip className="bg-[#fff1e7] text-xs text-[#b76d32]">
                        {item.style}
                      </Chip>
                    ) : null}
                  </CardHeader>
                  <Divider className="bg-white/80" />
                  <CardBody className="space-y-3 text-xs text-[#7a5848]">
                    <div className="flex flex-wrap gap-2">
                      {item.price && (
                        <Chip className="bg-[#ffe8d5] text-xs text-[#9a4b2e]">
                          {item.price}
                        </Chip>
                      )}
                      {item.size && (
                        <Chip className="bg-[#eaf5ff] text-xs text-[#3d5f8a]">
                          {item.size}
                        </Chip>
                      )}
                      {item.serving && (
                        <Chip className="bg-[#f2f9ef] text-xs text-[#3a6b46]">
                          {item.serving}
                        </Chip>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div>
                        <div className="text-[#b08a78]">蔵元</div>
                        <div className="font-medium text-[#4c352a]">
                          {item.brewery || "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#b08a78]">産地</div>
                        <div className="font-medium text-[#4c352a]">
                          {item.region || "-"}
                        </div>
                      </div>
                    </div>
                    {item.notes && (
                      <div className="rounded-2xl border border-[#f3e6dd] bg-[#fff9f4] px-3 py-2 text-[11px] text-[#7a5848]">
                        {item.notes}
                      </div>
                    )}
                    <div className="text-[10px] text-[#b08a78]">
                      信頼度 {Math.round((item.confidence || 0) * 100)}%
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          </section>
        </main>
      </div>

      <Modal
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        placement="bottom"
        backdrop="blur"
        className="m-0"
      >
        <ModalContent className="rounded-t-3xl">
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1">
                <span className="text-lg font-semibold text-[#2b1b12]">
                  新規店舗のメニューを読み取る
                </span>
                <span className="text-xs text-[#7c5b4a]">
                  写真は最大{MAX_IMAGES}枚までまとめて送信できます。
                </span>
              </ModalHeader>
              <ModalBody className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-[#7c5b4a]">
                    店名（任意）
                  </label>
                  <input
                    value={storeName}
                    onChange={(event) => setStoreName(event.target.value)}
                    placeholder="例）酒場 まる吉"
                    className="w-full rounded-2xl border border-white/70 bg-white/70 px-4 py-3 text-sm text-[#2b1b12] outline-none focus:border-[#ffb27a]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Button
                    className="h-12 rounded-2xl bg-[#2b1b12] text-white"
                    onPress={openCamera}
                  >
                    写真を撮る
                  </Button>
                  <Button
                    variant="flat"
                    className="h-12 rounded-2xl border border-[#2b1b12]/10 bg-white"
                    onPress={openGallery}
                  >
                    写真を追加
                  </Button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#7c5b4a]">
                    <span>選択済み {files.length} 枚</span>
                    <span>{files.length >= MAX_IMAGES ? "上限に達しました" : ""}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {previews.map((preview, index) => (
                      <div
                        key={preview.url}
                        className="relative overflow-hidden rounded-2xl border border-white/80 bg-white/70"
                      >
                        <img
                          src={preview.url}
                          alt={`preview-${index}`}
                          className="h-24 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(index)}
                          className="absolute right-2 top-2 rounded-full bg-white/80 px-2 py-1 text-[10px] text-[#2b1b12]"
                        >
                          削除
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    handleFiles(event.target.files);
                    event.currentTarget.value = "";
                  }}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    handleFiles(event.target.files);
                    event.currentTarget.value = "";
                  }}
                />
              </ModalBody>
              <ModalFooter className="flex gap-2">
                <Button
                  variant="flat"
                  className="h-12 flex-1 rounded-2xl border border-[#2b1b12]/10"
                  onPress={onClose}
                >
                  閉じる
                </Button>
                <Button
                  className="h-12 flex-1 rounded-2xl bg-[#ffb27a] text-[#2b1b12]"
                  isDisabled={files.length === 0 || isLoading}
                  onPress={handleScan}
                >
                  {isLoading ? "読み取り中…" : "送信"}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
