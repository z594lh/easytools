/**
 * 工具站清单：新增工具时在这里加一条，首页会自动生成分类、搜索与卡片。
 * 只保留已上线的工具，未实现的功能不要放进来。
 */

export const CATEGORIES = {
  file: "文件处理",
  image: "图片工具",
  doc: "文档工具",
  text: "文本工具",
};

export const CATEGORY_ORDER = ["file", "image", "doc", "text"];

export const TOOLS = [
  {
    id: "rename",
    name: "批量重命名",
    description: "插入编号、查找替换、删除文本、智能识别与自定义命名，直接修改本地文件名或打包下载。",
    href: "/rename/",
    category: "file",
    status: "live",
    icon: "rename",
    keywords: ["重命名", "改名", "rename", "批量", "文件名", "编号"],
  },
  {
    id: "image-resize",
    name: "图片压缩",
    description: "按目标大小或指定尺寸批量压缩图片，支持 JPG、PNG、WebP 格式转换，全部在本地处理。",
    href: "/image-resize/",
    category: "image",
    status: "live",
    icon: "resize",
    keywords: ["图片", "压缩", "缩小", "尺寸", "resize", "kb", "mb", "jpg", "png", "webp", "批量"],
  },
  {
    id: "image-crop",
    name: "图片裁剪",
    description: "拖拽选区裁剪图片，支持自由裁剪与 1:1、4:3、16:9 等常用比例，全部在本地处理。",
    href: "/image-crop/",
    category: "image",
    status: "live",
    icon: "crop",
    keywords: ["图片", "裁剪", "crop", "比例", "1:1", "16:9", "截图"],
  },
  {
    id: "circle-crop",
    name: "圆形裁剪",
    description: "把图片裁剪成圆形头像，支持常用头像尺寸与透明背景，全部在本地处理。",
    href: "/circle-crop/",
    category: "image",
    status: "live",
    icon: "circleCrop",
    keywords: ["圆形", "头像", "裁剪", "circle", "avatar", "透明背景", "png"],
  },
  {
    id: "pdf-stamp",
    name: "PDF 盖章",
    description: "上传合同，拖拽印章到目标位置，支持选择页码、批量处理与安全码默认印章。",
    href: "/pdf-stamp/",
    category: "doc",
    status: "live",
    icon: "stamp",
    keywords: ["pdf", "盖章", "印章", "合同", "签订", "stamp", "批量"],
  },
];

export const ICONS = {
  rename:
    '<path d="M4 5h9M4 10h6M4 19h7"/><path d="M15 13l4 4-4 4"/><path d="M19 17H9"/>',
  resize:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M8 9.5h3.4M8 9.5v3.4M16 14.5h-3.4M16 14.5v-3.4"/>',
  crop:
    '<path d="M7 3v14a1 1 0 0 0 1 1h13"/><path d="M3 7h14a1 1 0 0 1 1 1v13"/>',
  circleCrop:
    '<circle cx="12" cy="12" r="7.2"/><path d="M3.5 3.5h4M3.5 3.5v4M20.5 20.5h-4M20.5 20.5v-4"/>',
  stamp:
    '<circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="3.2"/><path d="M12 4.8v1.8M12 17.4v1.8M4.8 12h1.8M17.4 12h1.8"/>',
};

export const CATEGORY_ICONS = {
  file:
    '<path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l1.8 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2z"/>',
  image:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M20 15.5l-4.5-4.5L5 20"/>',
  doc:
    '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M9.5 12h5M9.5 16h5"/>',
  text:
    '<path d="M4 6h16M4 12h10M4 18h13"/>',
};
