export type DocPage = {
  id: string;
  /** PNG/JPEG data URL of the rendered page image. */
  image: string;
  width: number;
  height: number;
};

export type DocSource = "scan" | "import" | "tool" | "sample";

export type Doc = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  source: DocSource;
  pages: DocPage[];
  /** Base64 data URL of the PDF, when the doc has one. */
  pdfData?: string | undefined;
  pageCount: number;
  size: number;
  folderId?: string | null;
  favorite: boolean;
  trashed: boolean;
  tags: string[];
  ocrText?: string | undefined;
  ocrLang?: string | undefined;
  signed?: boolean | undefined;
};

export type Folder = {
  id: string;
  name: string;
  createdAt: number;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
};

export type Settings = {
  theme: "dark" | "light";
  defaultFilter: FilterId;
  ocrLang: string;
  autoOcr: boolean;
  jpegQuality: number;
  gridView: boolean;
};

export type FilterId = "original" | "document" | "grayscale" | "blackwhite" | "photo";

export type ToolGroup = "organise" | "convert" | "optimise" | "secure" | "edit";

export type ToolMeta = {
  slug: string;
  name: string;
  description: string;
  group: ToolGroup;
  icon: string;
  /** Number of input files the tool accepts. */
  inputs: "one" | "many";
  accept: string;
  serverRequired?: boolean;
};
