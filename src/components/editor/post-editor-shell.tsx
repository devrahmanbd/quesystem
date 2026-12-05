import { useState, useEffect, useRef, useMemo } from "react";
import { Editor, Node, mergeAttributes } from "@tiptap/core";

type EditorContent = NonNullable<NonNullable<ConstructorParameters<typeof Editor>[0]>["content"]>;
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eye,
  Save,
  MoreHorizontal,
  List,
  Quote,
  Link2,
  Minus,
  Trash2,
  Plus,
  Check,
  AlertCircle,
  Clock,
  ExternalLink,
} from "@/components/icons";
import {
  Undo2,
  Redo2,
  ListTree,
  PanelRightClose,
  PanelRightOpen,
  Bold,
  Italic,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  ListOrdered,
  Image as ImageIcon,
  Code2,
  History,
} from "./editor-glyphs";
import { sanitizePastedHtml } from "@/lib/editor/paste-sanitizer";
import { LinkDialog } from "@/components/editor/link-dialog";
import { ImageDialog, type ImageInsertData } from "@/components/editor/image-dialog";
import { validateAndSanitizeSourceHtml } from "@/lib/editor/html-source-validator";
import { calculateEditorStats, crashRecovery } from "@/lib/editor/editor-stats";
import { SeoPanel } from "@/components/seo/SeoPanel";
import { InternalLinkingPanel } from "@/components/seo/internal-linking-panel";
import { analyzeSeo } from "@/lib/seo/analyzer";
import { PostPublishBox } from "@/components/editor/post-publish-box";
import { CategoriesBox } from "@/components/editor/categories-box";
import type { CategoryItem } from "@/components/editor/category-tree";
import { TagsBox, type TagItem } from "@/components/editor/tags-box";
import {
  FeaturedImagePanel,
  type FeaturedMediaItem,
} from "@/components/editor/featured-image-panel";
import { ExcerptPanel } from "@/components/editor/excerpt-panel";
import { SlugPermalinkEditor } from "@/components/editor/slug-permalink-editor";
import { PostRevisionsDialog, type RevertedPost } from "@/components/editor/post-revisions-dialog";
import { savePostDraft, savePostAutosave, transitionPost } from "@/lib/posts.functions";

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
  categories: CategoryItem[];
  assignedCategoryIds: string[];
  tags: TagItem[];
  assignedTagIds: string[];
  authors?: Array<{ id: string; name: string; role: string }>;
  revisionsCount?: number;
  featuredMedia?: FeaturedMediaItem | null;
  latestAutosave?: {
    versionNo: number;
    createdAt: string;
    snapshot: Record<string, unknown>;
  } | null;
  companySlug?: string;
  canPublish?: boolean;
  canEditOthers?: boolean;
  onBack: () => void;
}

export function PostEditorShell({
  post,
  categories: initialCategories,
  assignedCategoryIds: initialAssignedCatIds,
  tags: initialTags,
  assignedTagIds: initialAssignedTagIds,
  authors = [],
  revisionsCount = 0,
  featuredMedia: initialFeaturedMedia,
  latestAutosave,
  companySlug = "demo",
  canPublish = true,
  canEditOthers = false,
  onBack,
}: PostEditorShellProps) {
  const qc = useQueryClient();
  const saveDraftFn = useServerFn(savePostDraft);
  const saveAutosaveFn = useServerFn(savePostAutosave);
  const transitionFn = useServerFn(transitionPost);

  // Core metadata state
  const [title, setTitle] = useState(post.title || "Untitled Post");
  const [slug, setSlug] = useState(post.slug || "");
  const [excerpt, setExcerpt] = useState(post.excerpt || "");
  const [status, setStatus] = useState(post.status || "draft");
  const [scheduledFor, setScheduledFor] = useState<string | null>(post.scheduled_for || null);
  const [authorId, setAuthorId] = useState<string | null>(post.author_id || null);

  // Stored in content_json meta
  const contentMeta =
    post.content_json && typeof post.content_json === "object"
      ? (post.content_json as { _meta?: unknown })._meta
      : undefined;
  const postContentMeta =
    contentMeta && typeof contentMeta === "object"
      ? (contentMeta as {
          visibility?: "public" | "unlisted" | "private";
          is_sticky?: boolean;
        })
      : {};
  const [visibility, setVisibility] = useState<"public" | "unlisted" | "private">(
    postContentMeta.visibility || "public",
  );
  const [isSticky, setIsSticky] = useState<boolean>(postContentMeta.is_sticky || false);

  // Taxonomy state
  const [categoryIds, setCategoryIds] = useState<string[]>(initialAssignedCatIds || []);
  const [tagIds, setTagIds] = useState<string[]>(initialAssignedTagIds || []);
  const [featuredMedia, setFeaturedMedia] = useState<FeaturedMediaItem | null>(
    initialFeaturedMedia || null,
  );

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
  const [showRevisionsDialog, setShowRevisionsDialog] = useState(false);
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

  // Crash Recovery Banner State (Step 149)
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
  // The editor is created once per post id; its initial content is read
  // through a ref so content-only prop updates don't recreate the instance
  // (and wipe focus / undo history).
  const postRef = useRef(post);
  postRef.current = post;
  const editorHtmlRef = useRef(editorHtml);
  editorHtmlRef.current = editorHtml;

  useEffect(() => {
    if (!editorContainerRef.current) return;

    let initialContent: EditorContent = "<p></p>";
    if (postRef.current.content_json) {
      const tree = (postRef.current.content_json as { tree?: EditorContent } | null)?.tree;
      initialContent = tree || (postRef.current.content_json as EditorContent);
    } else if (postRef.current.content_text) {
      initialContent = postRef.current.content_text;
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

    if (
      local &&
      local.timestamp > postUpdatedAt + 10000 &&
      local.html &&
      local.html !== editorHtmlRef.current
    ) {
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
          title: (latestAutosave.snapshot.title as string) || postRef.current.title,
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
          contentJson: {
            tree: editor.getJSON(),
            _meta: { visibility, is_sticky: isSticky },
          },
        },
      }).catch(() => {
        // Non-blocking autosave error
      });
    }, 25000);

    return () => {
      clearTimeout(localTimer);
      clearTimeout(serverTimer);
    };
  }, [
    isDirty,
    title,
    editor,
    editorHtml,
    post.id,
    post.company_id,
    visibility,
    isSticky,
    saveAutosaveFn,
  ]);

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

      const json = {
        tree: editor.getJSON(),
        _meta: { visibility, is_sticky: isSticky },
      };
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
          authorId,
          isSticky,
          visibility,
          scheduledFor,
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
      void qc.invalidateQueries({ queryKey: ["post-revisions", post.id] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message || "Failed to save draft" : "Failed to save draft",
      );
    },
  });

  // Status transition mutation
  const transitionMutation = useMutation({
    mutationFn: async (payload: {
      command: "publish_reviewed" | "return_to_draft" | "trash" | "schedule";
      scheduledFor?: string;
    }) => {
      return transitionFn({
        data: {
          postId: post.id,
          companyId: post.company_id,
          command: payload.command,
          scheduledFor: payload.scheduledFor ?? null,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: (res) => {
      setStatus(res.status);
      if (res.status === "scheduled") {
        toast.success("Post scheduled successfully");
      } else if (res.status === "published") {
        toast.success("Post published successfully");
      } else if (res.status === "draft") {
        toast.success("Post returned to draft");
      }
      void qc.invalidateQueries({ queryKey: ["posts-list-v2"] });
      void qc.invalidateQueries({ queryKey: ["post-editor", post.id] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message || "Failed to update status" : "Failed to update status",
      );
    },
  });

  // Step 159: Editor keyboard shortcuts (Ctrl/Cmd+S, Ctrl/Cmd+K, Ctrl/Cmd+B, Ctrl/Cmd+I)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        saveMutation.mutate();
      } else if (key === "k") {
        e.preventDefault();
        if (editor) {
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
        }
      } else if (key === "b" && editor && !editor.isFocused) {
        e.preventDefault();
        editor.chain().focus().toggleBold().run();
      } else if (key === "i" && editor && !editor.isFocused) {
        e.preventDefault();
        editor.chain().focus().toggleItalic().run();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editor, saveMutation]);

  // Handle HTML Source Toggle (Step 148)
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
      editor.commands.setContent(recoveryBanner.content as EditorContent);
      setEditorHtml(editor.getHTML());
    }
    setIsDirty(true);
    setRecoveryBanner(null);
    toast.success("Backup restored successfully!");
  };

  // Revert revision callback (Step 155)
  const handleRevisionRestored = (updatedPost: RevertedPost) => {
    if (updatedPost.title) setTitle(updatedPost.title);
    if (updatedPost.slug) setSlug(updatedPost.slug);
    if (editor) {
      if (updatedPost.content_text) {
        editor.commands.setContent(updatedPost.content_text);
      } else if (updatedPost.content_json) {
        const tree = (updatedPost.content_json as { tree?: EditorContent } | null)?.tree;
        editor.commands.setContent(tree || (updatedPost.content_json as EditorContent));
      }
      setEditorHtml(editor.getHTML());
    }
    setIsDirty(false);
  };

  // Document Outline extractor. The doc object is read during render so
  // the memo tracks it (the editor instance itself is stable; its doc
  // changes on every transaction).
  const doc = editor?.state.doc;
  const headings = useMemo(() => {
    if (!editor || !doc) return [];
    const items: Array<{ level: number; text: string }> = [];
    doc.descendants((node) => {
      if (node.type.name === "heading") {
        items.push({
          level: node.attrs.level,
          text: node.textContent,
        });
      }
    });
    return items;
  }, [editor, doc]);

  // Step 161: Live SEO report from Phase J analyzer. The editor text is
  // read during render (a pure read) so the memo tracks content changes;
  // the editor instance itself is stable.
  const editorText = editor?.getText() ?? "";
  const seoReport = useMemo(() => {
    return analyzeSeo({
      title,
      slug,
      description: excerpt,
      content: editorText || post.content_text || "",
      ogImage: featuredMedia?.storage_path,
    });
  }, [title, slug, excerpt, editorText, post.content_text, featuredMedia?.storage_path]);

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
          {isSticky && (
            <span className="rounded bg-primary/20 text-primary px-1.5 py-0.5 text-[9px] font-semibold border border-primary/30 uppercase">
              Sticky
            </span>
          )}
          {/* Step 161: SEO Badge reflecting Phase J analyzer */}
          <button
            type="button"
            data-testid="seo-score-badge"
            onClick={() => {
              setIsSidebarOpen(true);
              setSidebarTab("post");
            }}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border transition-all ${
              seoReport.score >= 80
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25"
                : seoReport.score >= 50
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30 hover:bg-amber-500/25"
                  : "bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25"
            }`}
            title={`SEO Score: ${seoReport.score}/100 (${seoReport.checks.filter((c) => c.passed).length}/${seoReport.checks.length} checks passed). Click to view SEO suite.`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                seoReport.score >= 80
                  ? "bg-emerald-400"
                  : seoReport.score >= 50
                    ? "bg-amber-400"
                    : "bg-rose-400"
              }`}
            />
            <span>SEO {seoReport.score}</span>
          </button>
          {isDirty && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse"
              title="Unsaved changes"
            />
          )}
        </div>

        {/* Right Toolbar Group: Preview · Mode toggles · Sidebar toggle · Save · Overflow */}
        <div className="flex items-center gap-1.5">
          {/* Plain text paste toggle (Step 145) */}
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

          {/* HTML Source Toggle (Step 148) */}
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

          {/* Revisions History Trigger (Step 154) */}
          <button
            type="button"
            onClick={() => setShowRevisionsDialog(true)}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Open Revision History"
          >
            <History className="h-4 w-4" />
            <span className="hidden lg:inline">{revisionsCount}</span>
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
                      transitionMutation.mutate({ command: "publish_reviewed" });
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
                      transitionMutation.mutate({ command: "return_to_draft" });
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

                <button
                  type="button"
                  onClick={() => {
                    setShowOverflow(false);
                    setShowRevisionsDialog(true);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-foreground hover:bg-muted"
                >
                  <History className="h-3.5 w-3.5 text-primary" />
                  View Revisions ({revisionsCount})
                </button>

                <div className="my-1 border-t border-border" />

                <button
                  type="button"
                  onClick={() => {
                    setShowOverflow(false);
                    if (confirm("Move this post to trash?")) {
                      transitionMutation.mutate({ command: "trash" });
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
              An unsaved backup from <strong>{recoveryBanner.timestamp}</strong> was recovered for
              this post.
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
        <div
          role="toolbar"
          aria-label="Formatting toolbar"
          className="sticky top-14 z-30 flex flex-wrap items-center gap-1 border-b border-border bg-card/90 px-4 py-1.5 backdrop-blur"
        >
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("bold")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Bold (⌘B)"
            aria-label="Bold"
            aria-pressed={editor.isActive("bold")}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("italic")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Italic (⌘I)"
            aria-label="Italic"
            aria-pressed={editor.isActive("italic")}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("strike")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Strikethrough"
            aria-label="Strikethrough"
            aria-pressed={editor.isActive("strike")}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border" />

          {/* Headings */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`flex h-7 px-2 items-center justify-center rounded text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("heading", { level: 2 })
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Heading 2"
            aria-label="Heading 2"
            aria-pressed={editor.isActive("heading", { level: 2 })}
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={`flex h-7 px-2 items-center justify-center rounded text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("heading", { level: 3 })
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Heading 3"
            aria-label="Heading 3"
            aria-pressed={editor.isActive("heading", { level: 3 })}
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
            className={`flex h-7 px-2 items-center justify-center rounded text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("heading", { level: 4 })
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Heading 4"
            aria-label="Heading 4"
            aria-pressed={editor.isActive("heading", { level: 4 })}
          >
            <Heading4 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border" />

          {/* Lists */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("bulletList")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Bullet List"
            aria-label="Bullet list"
            aria-pressed={editor.isActive("bulletList")}
          >
            <List className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("orderedList")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Ordered List"
            aria-label="Numbered list"
            aria-pressed={editor.isActive("orderedList")}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>

          {/* Blockquote */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("blockquote")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Blockquote"
            aria-label="Blockquote"
            aria-pressed={editor.isActive("blockquote")}
          >
            <Quote className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border" />

          {/* Link Dialog */}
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
            className={`flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              editor.isActive("link")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
            title="Insert / Edit Link (⌘K)"
            aria-label="Insert or edit link"
            aria-pressed={editor.isActive("link")}
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>

          {editor.isActive("link") && (
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetLink().run()}
              className="text-[11px] text-muted-foreground hover:text-foreground underline px-1 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded"
              aria-label="Remove link"
            >
              Unlink
            </button>
          )}

          {/* Image Dialog */}
          <button
            type="button"
            onClick={() => {
              setIsSettingFeaturedImage(false);
              setImageDialogOpen(true);
            }}
            className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            title="Insert Image"
            aria-label="Insert image from media library"
          >
            <ImageIcon className="h-3.5 w-3.5" />
          </button>

          {/* Horizontal Rule */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            className="flex h-7 w-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            title="Horizontal Rule"
            aria-label="Horizontal line"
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

              {/* Step 153: Slug & Permalink Editor with live inline edit */}
              <SlugPermalinkEditor
                slug={slug}
                title={title}
                companySlug={companySlug}
                onSaveSlug={(newSlug) => {
                  setSlug(newSlug);
                  setIsDirty(true);
                }}
                canEdit={true}
              />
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
              /* HTML Source View with live validation (Step 148) */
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
                  {/* Step 150 & 154: WP-Style Publish Box */}
                  <PostPublishBox
                    status={status}
                    visibility={visibility}
                    onVisibilityChange={(v) => {
                      setVisibility(v);
                      setIsDirty(true);
                    }}
                    isSticky={isSticky}
                    onStickyChange={(s) => {
                      setIsSticky(s);
                      setIsDirty(true);
                    }}
                    scheduledFor={scheduledFor}
                    onSchedule={async (dt) => {
                      setScheduledFor(dt);
                      await transitionMutation.mutateAsync({
                        command: "schedule",
                        scheduledFor: dt,
                      });
                    }}
                    onCancelSchedule={async () => {
                      setScheduledFor(null);
                      await transitionMutation.mutateAsync({
                        command: "return_to_draft",
                      });
                    }}
                    authorId={authorId}
                    authors={authors}
                    onAuthorChange={(aId) => {
                      setAuthorId(aId);
                      setIsDirty(true);
                    }}
                    revisionsCount={revisionsCount}
                    onOpenRevisions={() => setShowRevisionsDialog(true)}
                    onPublishNow={async () => {
                      await transitionMutation.mutateAsync({ command: "publish_reviewed" });
                    }}
                    onRevertToDraft={async () => {
                      await transitionMutation.mutateAsync({ command: "return_to_draft" });
                    }}
                    onMoveToTrash={async () => {
                      await transitionMutation.mutateAsync({ command: "trash" });
                    }}
                    canPublish={canPublish}
                    canEditOthers={canEditOthers}
                    isSaving={saveMutation.isPending}
                  />

                  {/* Word Count & Reading Time Stats */}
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

                  {/* Step 151: Hierarchical Categories Box */}
                  <div className="pt-4">
                    <CategoriesBox
                      companyId={post.company_id}
                      categories={initialCategories}
                      selectedCategoryIds={categoryIds}
                      onChange={(ids) => {
                        setCategoryIds(ids);
                        setIsDirty(true);
                      }}
                      canEdit={true}
                    />
                  </div>

                  {/* Step 152: Autocomplete Tags Box */}
                  <div className="pt-4">
                    <TagsBox
                      companyId={post.company_id}
                      allTags={initialTags}
                      selectedTagIds={tagIds}
                      onChange={(ids) => {
                        setTagIds(ids);
                        setIsDirty(true);
                      }}
                      canEdit={true}
                    />
                  </div>

                  {/* Step 153: Excerpt Panel with Counter */}
                  <div className="pt-4">
                    <ExcerptPanel
                      excerpt={excerpt}
                      onChange={(newExcerpt) => {
                        setExcerpt(newExcerpt);
                        setIsDirty(true);
                      }}
                      canEdit={true}
                    />
                  </div>

                  {/* Step 153: Featured Image Panel */}
                  <div className="pt-4">
                    <FeaturedImagePanel
                      featuredMedia={featuredMedia}
                      onOpenPicker={() => {
                        setIsSettingFeaturedImage(true);
                        setImageDialogOpen(true);
                      }}
                      onRemove={() => {
                        setFeaturedMedia(null);
                        setIsDirty(true);
                      }}
                      canEdit={true}
                    />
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

                  {/* Step 181: Internal Linking Suggestions Card */}
                  <div className="pt-4">
                    <InternalLinkingPanel
                      companyId={post.company_id}
                      currentId={post.id}
                      title={title}
                      content={editorHtml}
                      onInsertLink={(linkText, linkUrl) => {
                        if (!editor) return;
                        editor
                          .chain()
                          .focus()
                          .insertContent(` <a href="${linkUrl}">${linkText}</a> `)
                          .run();
                        setIsDirty(true);
                      }}
                    />
                  </div>
                </>
              ) : (
                /* Block Tab */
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
      {/* Dialogs: Link Dialog, Image Dialog, Preview Modal, Revisions Dialog       */}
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
              rel: link.nofollow ? "nofollow" : link.openInNewTab ? "noopener noreferrer" : null,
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

      {/* Step 154 & 155: Post Revisions Dialog with Diff & Restore */}
      <PostRevisionsDialog
        isOpen={showRevisionsDialog}
        postId={post.id}
        companyId={post.company_id}
        currentTitle={title}
        currentContentHtml={editorHtml}
        currentSlug={slug}
        onRestore={handleRevisionRestored}
        onClose={() => setShowRevisionsDialog(false)}
        canRestore={canPublish}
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
