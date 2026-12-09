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
  stamp:
    '<circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="3.2"/><path d="M12 4.8v1.8M12 17.4v1.8M4.8 12h1.8M17.4 12h1.8"/>',
};
