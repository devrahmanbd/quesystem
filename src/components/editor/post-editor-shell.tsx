import { useState, useEffect, useRef, useMemo } from "react";
import { Editor, Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Undo2,
  Redo2,
  ListTree,
  Eye,
  PanelRightClose,
  PanelRightOpen,
  Save,
  MoreHorizontal,
  Bold,
  Italic,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  Quote,
  Link2,
  Image as ImageIcon,
  Minus,
  Code2,
  Trash2,
  Plus,
  Check,
  AlertCircle,
  Clock,
  ExternalLink,
} from "@/components/icons";
import { sanitizePastedHtml } from "@/lib/editor/paste-sanitizer";
import { LinkDialog } from "@/components/editor/link-dialog";
import { ImageDialog, type ImageInsertData } from "@/components/editor/image-dialog";
import { validateAndSanitizeSourceHtml } from "@/lib/editor/html-source-validator";
import { calculateEditorStats, crashRecovery } from "@/lib/editor/editor-stats";
import { SeoPanel } from "@/components/seo/SeoPanel";
import {
  savePostDraft,
  savePostAutosave,
  transitionPost,
  createPostTag,
} from "@/lib/posts.functions";

export const CustomImageNode = Node.create({
  name: "image",
  inline: false,
  group: "block",
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      caption: { default: null },
      alignment: { default: "center" },
      class: { default: "rounded-lg max-w-full my-4 mx-auto block" },
    };
  },
  parseHTML() {
    return [{ tag: "img[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const alignmentClass =
      HTMLAttributes.alignment === "left"
        ? "mr-auto block"
        : HTMLAttributes.alignment === "right"
          ? "ml-auto block"
          : HTMLAttributes.alignment === "full"
            ? "w-full block"
            : "mx-auto block";
    return [
      "img",
      mergeAttributes(HTMLAttributes, {
        class: `rounded-lg max-w-full my-4 ${alignmentClass}`,
      }),
    ];
  },
});

export interface PostEditorShellProps {
  post: {
    id: string;
    company_id: string;
    slug: string;
    title: string;
    status: string;
    excerpt: string | null;
    content_json: unknown;
    content_text: string | null;
    seo: Record<string, unknown> | null;
    featured_media_id: string | null;
    published_at: string | null;
    updated_at: string;
    scheduled_for?: string | null;
    author_id?: string | null;
  };
  categories: Array<{ id: string; name: string; slug: string; is_default: boolean }>;
  assignedCategoryIds: string[];
  tags: Array<{ id: string; name: string; slug: string }>;
  assignedTagIds: string[];
  featuredMedia?: {
    id: string;
    storage_path: string;
    alt: string | null;
    caption: string | null;
  } | null;
  latestAutosave?: {
    versionNo: number;
    createdAt: string;
    snapshot: Record<string, unknown>;
  } | null;
  companySlug?: string;
  onBack: () => void;
}

export function PostEditorShell({
  post,
  categories: initialCategories,
  assignedCategoryIds: initialAssignedCatIds,
  tags: initialTags,
  assignedTagIds: initialAssignedTagIds,
  featuredMedia: initialFeaturedMedia,
  latestAutosave,
  companySlug = "demo",
  onBack,
}: PostEditorShellProps) {
  const qc = useQueryClient();
  const saveDraftFn = useServerFn(savePostDraft);
  const saveAutosaveFn = useServerFn(savePostAutosave);
  const transitionFn = useServerFn(transitionPost);
  const createTagFn = useServerFn(createPostTag);

  // Core state
  const [title, setTitle] = useState(post.title || "Untitled Post");
  const [slug, setSlug] = useState(post.slug || "");
  const [excerpt, setExcerpt] = useState(post.excerpt || "");
  const [status, setStatus] = useState(post.status || "draft");
  const [categoryIds, setCategoryIds] = useState<string[]>(initialAssignedCatIds || []);
  const [tagIds, setTagIds] = useState<string[]>(initialAssignedTagIds || []);
  const [allTags, setAllTags] = useState(initialTags || []);
  const [newTagInput, setNewTagInput] = useState("");
  const [featuredMedia, setFeaturedMedia] = useState(initialFeaturedMedia);

  // Editor modes & toolbars
  const [viewMode, setViewMode] = useState<"visual" | "source">("visual");
  const [sourceHtml, setSourceHtml] = useState("");
  const [sourceErrors, setSourceErrors] = useState<string[]>([]);
  const [pasteAsPlainText, setPasteAsPlainText] = useState(false);
  const pasteAsPlainTextRef = useRef(pasteAsPlainText);
  pasteAsPlainTextRef.current = pasteAsPlainText;

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<"post" | "block">("post");
  const [showOutline, setShowOutline] = useState(false);
  const [showOverflow, setShowOverflow] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Dialogs
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkInitialData, setLinkInitialData] = useState<{
    url: string;
    text: string;
    openInNewTab: boolean;
    nofollow: boolean;
  }>({ url: "", text: "", openInNewTab: false, nofollow: false });
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [isSettingFeaturedImage, setIsSettingFeaturedImage] = useState(false);

  // Crash Recovery Banner State
  const [recoveryBanner, setRecoveryBanner] = useState<{
    type: "local" | "server";
    timestamp: string;
    title: string;
    content: string | unknown;
  } | null>(null);

  // Tiptap instance
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorHtml, setEditorHtml] = useState("");

  // Stats
  const stats = useMemo(() => calculateEditorStats(editorHtml), [editorHtml]);

  // Initialize Tiptap
  useEffect(() => {
    if (!editorContainerRef.current) return;

    let initialContent: any = "<p></p>";
    if (post.content_json) {
      initialContent = post.content_json;
    } else if (post.content_text) {
      initialContent = post.content_text;
    }

    const instance = new Editor({
      element: editorContainerRef.current,
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3, 4] },
        }),
        LinkExtension.configure({
          openOnClick: false,
          HTMLAttributes: {
            class: "text-primary underline font-medium cursor-pointer",
          },
        }),
        CustomImageNode,
      ],
      content: initialContent,
      editorProps: {
        attributes: {
          class:
            "prose prose-invert max-w-none focus:outline-none min-h-[420px] text-foreground leading-relaxed px-1 py-2",
        },
        transformPastedHTML(html) {
          return sanitizePastedHtml(html, {
            pasteAsPlainText: pasteAsPlainTextRef.current,
          });
        },
      },
      onUpdate({ editor }) {
        const html = editor.getHTML();
        setEditorHtml(html);
        setIsDirty(true);
      },
    });

    setEditor(instance);
    setEditorHtml(instance.getHTML());

    return () => {
      instance.destroy();
    };
  }, [post.id]);

  // Step 149: Check crash recovery snapshot on mount
  useEffect(() => {
    const local = crashRecovery.load(post.id);
    const postUpdatedAt = new Date(post.updated_at).getTime();

    if (local && local.timestamp > postUpdatedAt + 10000 && local.html && local.html !== editorHtml) {
      setRecoveryBanner({
        type: "local",
        timestamp: new Date(local.timestamp).toLocaleTimeString(),
        title: local.title,
        content: local.html,
      });
      return;
    }

    if (latestAutosave && latestAutosave.snapshot) {
      const serverAutosaveTime = new Date(latestAutosave.createdAt).getTime();
      if (serverAutosaveTime > postUpdatedAt + 10000) {
        setRecoveryBanner({
          type: "server",
          timestamp: new Date(latestAutosave.createdAt).toLocaleTimeString(),
          title: (latestAutosave.snapshot.title as string) || post.title,
          content: latestAutosave.snapshot.content_json,
        });
      }
    }
  }, [post.id, post.updated_at, latestAutosave]);

  // Periodic autosave & local backup
  useEffect(() => {
    if (!isDirty || !editor) return;

    const localTimer = setTimeout(() => {
      crashRecovery.save(post.id, title, editor.getHTML());
    }, 5000);

    const serverTimer = setTimeout(() => {
      saveAutosaveFn({
        data: {
          postId: post.id,
          companyId: post.company_id,
          title,
          contentJson: editor.getJSON(),
        },
      }).catch(() => {
        // Non-blocking autosave error
      });
    }, 25000);

    return () => {
      clearTimeout(localTimer);
      clearTimeout(serverTimer);
    };
  }, [isDirty, title, editor, editorHtml, post.id, post.company_id]);

  // Save draft mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editor) return;

      // If in source mode, validate and update editor content first
      if (viewMode === "source") {
        const check = validateAndSanitizeSourceHtml(sourceHtml);
        if (!check.valid) {
          setSourceErrors(check.errors);
          throw new Error("Please fix HTML errors before saving.");
        }
        editor.commands.setContent(check.sanitizedHtml);
      }

      const json = editor.getJSON();
      const html = editor.getHTML();

      return saveDraftFn({
        data: {
          postId: post.id,
          companyId: post.company_id,
          title: title.trim() || "Untitled Post",
          slug: slug.trim() || post.slug,
          excerpt: excerpt.trim() || null,
          contentJson: json,
          contentText: html,
          featuredMediaId: featuredMedia?.id ?? null,
          categoryIds,
          tagIds,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: () => {
      setIsDirty(false);
      crashRecovery.clear(post.id);
      setRecoveryBanner(null);
      toast.success("Draft saved successfully");
      void qc.invalidateQueries({ queryKey: ["posts-list-v2"] });
      void qc.invalidateQueries({ queryKey: ["post-editor", post.id] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to save draft");
    },
  });

  // Status transition mutation
  const transitionMutation = useMutation({
    mutationFn: async (command: "publish_reviewed" | "return_to_draft" | "trash") => {
      return transitionFn({
        data: {
          postId: post.id,
          companyId: post.company_id,
          command,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: (res: any) => {
      setStatus(res.status);
      toast.success(`Post is now ${res.status}`);
      void qc.invalidateQueries({ queryKey: ["posts-list-v2"] });
      void qc.invalidateQueries({ queryKey: ["post-editor", post.id] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update status");
    },
  });

  // Handle HTML Source Toggle
  const handleToggleSource = () => {
    if (!editor) return;
    if (viewMode === "visual") {
      setSourceHtml(editor.getHTML());
      setSourceErrors([]);
      setViewMode("source");
    } else {
      const check = validateAndSanitizeSourceHtml(sourceHtml);
      if (!check.valid) {
        setSourceErrors(check.errors);
        toast.error("Invalid HTML rejected: please correct tags before returning to visual mode.");
        return;
      }
      editor.commands.setContent(check.sanitizedHtml);
      setEditorHtml(check.sanitizedHtml);
      setSourceErrors([]);
      setViewMode("visual");
    }
  };

  // Restore crash recovery
  const handleRestoreRecovery = () => {
    if (!recoveryBanner || !editor) return;
    setTitle(recoveryBanner.title);
    if (typeof recoveryBanner.content === "string") {
      editor.commands.setContent(recoveryBanner.content);
      setEditorHtml(recoveryBanner.content);
    } else {
      editor.commands.setContent(recoveryBanner.content as any);
      setEditorHtml(editor.getHTML());
    }
    setIsDirty(true);
    setRecoveryBanner(null);
    toast.success("Backup restored successfully!");
  };

  // Tag creation handler
  const handleAddTag = async () => {
    const name = newTagInput.trim();
    if (!name) return;
    try {
      const tag = await createTagFn({
        data: { companyId: post.company_id, name },
      });
      if (!allTags.some((t) => t.id === tag.id)) {
        setAllTags([...allTags, tag]);
      }
      if (!tagIds.includes(tag.id)) {
        setTagIds([...tagIds, tag.id]);
        setIsDirty(true);
      }
      setNewTagInput("");
    } catch (e: any) {
      toast.error(e.message || "Failed to add tag");
    }
  };

  // Document Outline extractor
  const headings = useMemo(() => {
    if (!editor) return [];
    const items: Array<{ level: number; text: string }> = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "heading") {
        items.push({
          level: node.attrs.level,
          text: node.textContent,
        });
      }
    });
    return items;
  }, [editor, editorHtml]);

  return (
    <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
      {/* ========================================================================= */}
      {/* Step 144: Sticky Single-Row Toolbar per §U3                              */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b border-border bg-card px-4 shadow-sm">
        {/* Left Toolbar Group: Back · Add · Undo/Redo · Outline */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Back to posts list"
            aria-label="Back to posts list"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border" />

          <button
            type="button"
            onClick={() => setImageDialogOpen(true)}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Insert Block / Media"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Add</span>
          </button>

          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 transition-colors"
            title="Undo (⌘Z)"
            aria-label="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 transition-colors"
            title="Redo (⌘⇧Z)"
            aria-label="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          {/* Outline Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowOutline(!showOutline)}
              className={`flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors ${
                showOutline ? "bg-muted text-foreground" : ""
              }`}
              title="Document Outline & Headings"
              aria-label="Document Outline"
            >
              <ListTree className="h-4 w-4" />
            </button>

            {showOutline && (
              <div className="absolute left-0 top-10 z-50 w-72 rounded-xl border border-border bg-card p-3 shadow-xl space-y-2">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="font-display text-xs font-semibold text-foreground">
                    Document Structure
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {headings.length} headings
                  </span>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-1 text-xs">
                  {headings.length === 0 ? (
                    <p className="text-muted-foreground text-xs py-2">
                      No headings found yet. Use H2–H4 to structure your article.
                    </p>
                  ) : (
                    headings.map((h, i) => (
                      <div
                        key={i}
                        className={`truncate py-1 px-2 rounded hover:bg-muted cursor-pointer text-muted-foreground hover:text-foreground ${
                          h.level === 2 ? "font-semibold pl-2" : h.level === 3 ? "pl-4" : "pl-6"
                        }`}
                      >
                        <span className="text-[10px] font-mono text-primary mr-1.5">
                          H{h.level}
                        </span>
                        {h.text || "(empty)"}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center: Document Title + Status Pill */}
        <div className="flex items-center gap-2 max-w-sm truncate text-center">
          <span className="font-display text-sm font-semibold truncate text-foreground">
            {title || "Untitled Post"}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
              status === "published"
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                : status === "scheduled"
                  ? "bg-sky-500/10 text-sky-400 border border-sky-500/20"
                  : "bg-muted text-muted-foreground border border-border"
            }`}
          >
            {status}
          </span>
          {isDirty && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse"
              title="Unsaved changes"
            />
          )}
        </div>

        {/* Right Toolbar Group: Preview · Mode toggles · Sidebar toggle · Save · Overflow */}
        <div className="flex items-center gap-1.5">
          {/* Step 145: Plain text paste toggle */}
          <button
            type="button"
            onClick={() => {
              setPasteAsPlainText(!pasteAsPlainText);
              toast.info(
                !pasteAsPlainText ? "Paste as plain text: ON" : "Paste with formatting: ON",
              );
            }}
            className={`hidden md:flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
              pasteAsPlainText
                ? "bg-primary/20 text-primary border border-primary/30"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
            title="Toggle Paste As Plain Text"
          >
            <span className="font-mono text-[10px]">T</span>
            <span className="text-[11px]">{pasteAsPlainText ? "Plain text" : "Formatted"}</span>
          </button>

          {/* Step 148: Source Toggle */}
          <button
            type="button"
            onClick={handleToggleSource}
            className={`flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
              viewMode === "source"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
            title="Toggle HTML Source View"
          >
            <Code2 className="h-4 w-4" />
            <span className="hidden sm:inline">HTML</span>
          </button>

          {/* Preview Button */}
          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Preview Post"
            aria-label="Preview"
          >
            <Eye className="h-4 w-4" />
          </button>

          {/* Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={`flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors ${
              isSidebarOpen ? "bg-muted text-foreground" : ""
            }`}
            title="Toggle Settings Sidebar"
            aria-label="Toggle Settings Sidebar"
          >
            {isSidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>

          <div className="mx-1 h-4 w-px bg-border" />

          {/* Save Button (Accent) */}
          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 disabled:opacity-50 transition-all"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saveMutation.isPending ? "Saving…" : isDirty ? "Save Draft" : "Saved"}</span>
          </button>

          {/* Overflow Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowOverflow(!showOverflow)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="More Actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {showOverflow && (
              <div className="absolute right-0 top-10 z-50 w-52 rounded-xl border border-border bg-card p-2 shadow-2xl space-y-1 text-xs">
                {status !== "published" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowOverflow(false);
                      transitionMutation.mutate("publish_reviewed");
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-foreground hover:bg-muted"
                  >
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Publish Post Now
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowOverflow(false);
                      transitionMutation.mutate("return_to_draft");
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-foreground hover:bg-muted"
                  >
                    <Undo2 className="h-3.5 w-3.5 text-amber-400" />
                    Revert to Draft
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowOverflow(false);
                    navigator.clipboard.writeText(
                      `${window.location.origin}/u/${companySlug}/blog/${slug}`,
                    );
                    toast.success("Public URL copied to clipboard!");
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-foreground hover:bg-muted"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                  Copy Public URL
                </button>

                <div className="my-1 border-t border-border" />

                <button
                  type="button"
                  onClick={() => {
                    setShowOverflow(false);
                    if (confirm("Move this post to trash?")) {
                      transitionMutation.mutate("trash");
                    }
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Move to Trash
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* Step 149: Crash Recovery Alert Banner                                     */}
      {/* ========================================================================= */}
      {recoveryBanner && (
        <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              An unsaved backup from <strong>{recoveryBanner.timestamp}</strong> was recovered for this
              post.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreRecovery}
              className="rounded bg-amber-400 px-2.5 py-1 font-semibold text-black hover:bg-amber-300"
            >
              Restore Backup
            </button>
            <button
              type="button"
              onClick={() => {
                crashRecovery.clear(post.id);
                setRecoveryBanner(null);
              }}
              className="rounded px-2 py-1 text-amber-400 hover:text-amber-200"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Formatting Bar (Sticky underneath top header)                             */}
      {/* ========================================================================= */}
      {viewMode === "visual" && editor && (
        <div className="sticky top-14 z-30 flex flex-wrap items-center gap-1 border-b border-border bg-card/90 px-4 py-1.5 backdrop-blur">
          {/* Bold */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("bold") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Bold (⌘B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>

          {/* Italic */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("italic") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Italic (⌘I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>

          {/* Strike */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("strike") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Strikethrough"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border" />

          {/* Headings */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`flex h-7 px-2 items-center justify-center rounded text-xs font-semibold transition-colors ${
              editor.isActive("heading", { level: 2 })
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Heading 2"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={`flex h-7 px-2 items-center justify-center rounded text-xs font-semibold transition-colors ${
              editor.isActive("heading", { level: 3 })
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Heading 3"
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
            className={`flex h-7 px-2 items-center justify-center rounded text-xs font-semibold transition-colors ${
              editor.isActive("heading", { level: 4 })
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Heading 4"
          >
            <Heading4 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border" />

          {/* Lists */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("bulletList") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Bullet List"
          >
            <List className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("orderedList") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Ordered List"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>

          {/* Blockquote */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("blockquote") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Blockquote"
          >
            <Quote className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border" />

          {/* Step 146: Link Dialog */}
          <button
            type="button"
            onClick={() => {
              const previousUrl = editor.getAttributes("link").href || "";
              setLinkInitialData({
                url: previousUrl,
                text: editor.state.doc.textBetween(
                  editor.state.selection.from,
                  editor.state.selection.to,
                ),
                openInNewTab: editor.getAttributes("link").target === "_blank",
                nofollow: Boolean(editor.getAttributes("link").rel?.includes("nofollow")),
              });
              setLinkDialogOpen(true);
            }}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
              editor.isActive("link") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
            title="Insert / Edit Link"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>

          {editor.isActive("link") && (
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetLink().run()}
              className="text-[11px] text-muted-foreground hover:text-foreground underline px-1"
            >
              Unlink
            </button>
          )}

          {/* Step 147: Image Dialog */}
          <button
            type="button"
            onClick={() => {
              setIsSettingFeaturedImage(false);
              setImageDialogOpen(true);
            }}
            className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted"
            title="Insert Image"
          >
            <ImageIcon className="h-3.5 w-3.5" />
          </button>

          {/* Horizontal Rule */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted"
            title="Horizontal Rule"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Editor Body: Main Canvas (Left/Center) + Settings Sidebar (Right)         */}
      {/* ========================================================================= */}
      <div className="flex flex-1 overflow-hidden">
        {/* Main Canvas Scroll Area */}
        <main className="flex-1 overflow-y-auto px-4 py-8 md:px-12 lg:px-24">
          <div className="mx-auto max-w-3xl space-y-6">
            {/* Giant In-Canvas Title Field (§U3) */}
            <div className="space-y-1">
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Add title…"
                className="w-full border-0 bg-transparent text-3xl md:text-5xl font-display font-extrabold text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-0"
              />

              {/* Permalink display under title (§U3) */}
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1">
                <span>Permalink:</span>
                <code className="rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                  /u/{companySlug}/blog/{slug}
                </code>
              </div>
            </div>

            {/* Featured Image Thumbnail banner if present */}
            {featuredMedia && (
              <div className="relative group rounded-xl border border-border bg-muted/30 overflow-hidden">
                <img
                  src={featuredMedia.storage_path}
                  alt={featuredMedia.alt || "Featured"}
                  className="w-full h-56 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setFeaturedMedia(null)}
                  className="absolute top-2 right-2 rounded-md bg-black/70 p-1.5 text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black"
                  title="Remove Featured Image"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Visual Canvas vs HTML Source View */}
            {viewMode === "visual" ? (
              <div
                ref={editorContainerRef}
                className="min-h-[450px] cursor-text rounded-xl border border-transparent p-2 focus-within:border-border/60 transition-colors"
              />
            ) : (
              /* Step 148: HTML Source View with live validation */
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono">HTML Source Editor (Strict Sanitization)</span>
                  <button
                    type="button"
                    onClick={handleToggleSource}
                    className="font-medium text-primary hover:underline"
                  >
                    Apply and return to Visual View →
                  </button>
                </div>

                {sourceErrors.length > 0 && (
                  <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertCircle className="h-4 w-4" />
                      HTML validation failed:
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      {sourceErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <textarea
                  value={sourceHtml}
                  onChange={(e) => {
                    setSourceHtml(e.target.value);
                    setIsDirty(true);
                    const res = validateAndSanitizeSourceHtml(e.target.value);
                    setSourceErrors(res.errors);
                  }}
                  rows={20}
                  className="w-full rounded-xl border border-border bg-muted/40 p-4 font-mono text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed"
                  placeholder="<p>Write your raw HTML here…</p>"
                />
              </div>
            )}
          </div>
        </main>

        {/* ========================================================================= */}
        {/* Settings Sidebar per §U3 (Post | Block tabs)                              */}
        {/* ========================================================================= */}
        {isSidebarOpen && (
          <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-y-auto">
            {/* Sidebar Tab Header */}
            <div className="flex border-b border-border">
              <button
                type="button"
                onClick={() => setSidebarTab("post")}
                className={`flex-1 py-3 text-xs font-semibold text-center border-b-2 transition-colors ${
                  sidebarTab === "post"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                Post Settings
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("block")}
                className={`flex-1 py-3 text-xs font-semibold text-center border-b-2 transition-colors ${
                  sidebarTab === "block"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                Block
              </button>
            </div>

            {/* Sidebar Content */}
            <div className="p-4 space-y-6 text-xs divide-y divide-border">
              {sidebarTab === "post" ? (
                <>
                  {/* Status Summary List (§U3) */}
                  <div className="space-y-3 pt-2">
                    <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      Status & Visibility
                    </h3>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Status</span>
                        <span className="font-semibold text-foreground uppercase">{status}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Updated</span>
                        <span className="text-foreground">
                          {new Date(post.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="space-y-1 pt-1">
                        <label className="block text-muted-foreground">Slug</label>
                        <input
                          type="text"
                          value={slug}
                          onChange={(e) => {
                            setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                            setIsDirty(true);
                          }}
                          className="w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Word Count & Reading Time (Step 149) */}
                  <div className="space-y-2 pt-4">
                    <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      Document Stats
                    </h3>
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="rounded border border-border bg-muted/40 p-2">
                        <div className="text-lg font-bold text-foreground">{stats.words}</div>
                        <div className="text-[10px] text-muted-foreground">Words</div>
                      </div>
                      <div className="rounded border border-border bg-muted/40 p-2">
                        <div className="text-lg font-bold text-foreground">
                          {stats.readingTimeMinutes}m
                        </div>
                        <div className="text-[10px] text-muted-foreground">Read Time</div>
                      </div>
                    </div>
                  </div>

                  {/* Categories Box */}
                  <div className="space-y-2 pt-4">
                    <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      Categories
                    </h3>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 rounded border border-border bg-background p-2">
                      {initialCategories.map((cat) => (
                        <label key={cat.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={categoryIds.includes(cat.id)}
                            onChange={(e) => {
                              setIsDirty(true);
                              if (e.target.checked) {
                                setCategoryIds([...categoryIds, cat.id]);
                              } else {
                                setCategoryIds(categoryIds.filter((id) => id !== cat.id));
                              }
                            }}
                            className="rounded border-border text-primary focus:ring-primary"
                          />
                          <span className="text-foreground">{cat.name}</span>
                        </label>
                      ))}
                      {initialCategories.length === 0 && (
                        <span className="text-muted-foreground text-[11px]">No categories yet.</span>
                      )}
                    </div>
                  </div>

                  {/* Tags Box */}
                  <div className="space-y-2 pt-4">
                    <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      Tags
                    </h3>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {tagIds.map((tid) => {
                        const tag = allTags.find((t) => t.id === tid);
                        return (
                          <span
                            key={tid}
                            className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2 py-0.5 text-[11px] text-primary"
                          >
                            #{tag ? tag.name : tid}
                            <button
                              type="button"
                              onClick={() => {
                                setTagIds(tagIds.filter((id) => id !== tid));
                                setIsDirty(true);
                              }}
                              className="text-primary hover:text-foreground"
                            >
                              ✕
                            </button>
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddTag();
                          }
                        }}
                        placeholder="New tag…"
                        className="flex-1 rounded border border-border bg-background px-2 py-1 text-xs text-foreground"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddTag()}
                        className="rounded bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {/* Excerpt Box */}
                  <div className="space-y-2 pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                        Excerpt
                      </h3>
                      <span className="text-[10px] text-muted-foreground">
                        {excerpt.length} / 500
                      </span>
                    </div>
                    <textarea
                      value={excerpt}
                      onChange={(e) => {
                        setExcerpt(e.target.value);
                        setIsDirty(true);
                      }}
                      rows={3}
                      maxLength={500}
                      placeholder="Write a short summary for listings and search previews…"
                      className="w-full rounded border border-border bg-background p-2 text-xs text-foreground focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  {/* Featured Image Box */}
                  <div className="space-y-2 pt-4">
                    <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      Featured Image
                    </h3>
                    {featuredMedia ? (
                      <div className="space-y-2">
                        <img
                          src={featuredMedia.storage_path}
                          alt={featuredMedia.alt || "Featured"}
                          className="w-full h-32 object-cover rounded border border-border"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsSettingFeaturedImage(true);
                              setImageDialogOpen(true);
                            }}
                            className="flex-1 rounded border border-border bg-muted py-1 text-xs text-foreground hover:bg-muted/80"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeaturedMedia(null);
                              setIsDirty(true);
                            }}
                            className="rounded border border-destructive/30 px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingFeaturedImage(true);
                          setImageDialogOpen(true);
                        }}
                        className="w-full rounded border border-dashed border-border py-4 text-center text-xs text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        + Set Featured Image
                      </button>
                    )}
                  </div>

                  {/* §U6 SEO Card */}
                  <div className="space-y-2 pt-4">
                    <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      SEO & Social Suite (§U6)
                    </h3>
                    <SeoPanel
                      entityType="post"
                      entityId={post.id}
                      companyId={post.company_id}
                      liveTitle={title}
                      liveDescription={excerpt}
                      liveSlug={slug}
                      liveContent={editorHtml}
                    />
                  </div>

                  {/* Move to trash red-outline button at bottom (§U3) */}
                  <div className="pt-6">
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm("Are you sure you want to move this post to trash?")) {
                          transitionMutation.mutate("trash");
                        }
                      }}
                      className="w-full rounded border border-destructive/40 bg-destructive/5 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      Move to Trash
                    </button>
                  </div>
                </>
              ) : (
                /* Block Tab: contextual block settings */
                <div className="space-y-4 pt-2">
                  <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                    Selected Block
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Click any block or element in the canvas to inspect and edit its typography and
                    properties.
                  </p>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Dialogs: Link Dialog, Image Dialog, Preview Modal                         */}
      {/* ========================================================================= */}
      <LinkDialog
        isOpen={linkDialogOpen}
        initialUrl={linkInitialData.url}
        initialText={linkInitialData.text}
        initialOpenInNewTab={linkInitialData.openInNewTab}
        initialNofollow={linkInitialData.nofollow}
        onSave={(link) => {
          if (!editor) return;
          editor
            .chain()
            .focus()
            .extendMarkRange("link")
            .setLink({
              href: link.url,
              target: link.openInNewTab ? "_blank" : null,
              rel: link.nofollow
                ? "nofollow"
                : link.openInNewTab
                  ? "noopener noreferrer"
                  : null,
            })
            .run();
          setIsDirty(true);
        }}
        onUnlink={() => {
          editor?.chain().focus().unsetLink().run();
          setIsDirty(true);
        }}
        onClose={() => setLinkDialogOpen(false)}
      />

      <ImageDialog
        isOpen={imageDialogOpen}
        companyId={post.company_id}
        onInsert={(data: ImageInsertData) => {
          if (isSettingFeaturedImage) {
            setFeaturedMedia({
              id: crypto.randomUUID(),
              storage_path: data.src,
              alt: data.alt,
              caption: data.caption || null,
            });
            setIsDirty(true);
          } else {
            if (!editor) return;
            editor
              .chain()
              .focus()
              .insertContent({
                type: "image",
                attrs: {
                  src: data.src,
                  alt: data.alt,
                  caption: data.caption,
                  alignment: data.alignment,
                },
              })
              .run();
            setIsDirty(true);
          }
        }}
        onClose={() => {
          setImageDialogOpen(false);
          setIsSettingFeaturedImage(false);
        }}
      />

      {/* Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-6 py-3">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" />
                <span className="font-display text-sm font-bold text-foreground">
                  Preview — {title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                ✕ Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-8 md:p-12">
              <article className="prose prose-invert max-w-none">
                <h1 className="text-4xl font-extrabold">{title}</h1>
                {featuredMedia && (
                  <img
                    src={featuredMedia.storage_path}
                    alt={featuredMedia.alt || "Featured"}
                    className="rounded-xl w-full h-72 object-cover my-6"
                  />
                )}
                <div dangerouslySetInnerHTML={{ __html: editorHtml }} />
              </article>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
