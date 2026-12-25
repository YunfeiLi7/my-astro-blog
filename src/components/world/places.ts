// Coordinates on the 1536 × 1024 garden scroll. The red impressions and
// their landscapes share a destination, including the pond reading room.
export const places = [
  {
    subject: "gate", href: "/home/", title: "近况", description: "近来读写与手边新作",
    mark: "近况", x: 399, y: 787,
    hit: "M8 600Q60 600 126 660Q238 550 380 703L515 757L497 920L340 1006L43 978Z",
  },
  {
    subject: "library", href: "/blog/", title: "博客", description: "技术笔记与诗文随笔",
    mark: "博客", x: 1077, y: 170,
    hit: "M602 269L674 223L656 165L979 135L1167 211L1161 401L723 427L693 370Z",
  },
  {
    subject: "willow", href: "/chores/making/", title: "造物录", description: "亲手做过的项目与实验",
    mark: "造物树", x: 363, y: 255,
    hit: "M195 513L277 435L291 300L453 184L578 227L631 329L543 355L510 479L537 680L373 660L283 593L183 578Z",
  },
  {
    // The projecting bough opens the interactive tree directly. The trunk
    // and crown still open the project catalogue through its ink painting.
    subject: "bough", href: "/willow/", title: "折柳", description: "与故人共系一笺，记下相逢",
    mark: "折柳", x: 614, y: 490, standalone: true,
    hit: "M631 329L715 421L803 483L757 573L537 680L510 479L543 355Z",
  },
  {
    subject: "rocks", href: "/chores/garden/", title: "语义花园", description: "循文意远近寻相邻篇章",
    mark: "语义花园", x: 116, y: 247,
    hit: "M0 30H202L372 174L253 245L265 466L60 510L0 430Z",
  },
  {
    subject: "pavilion", href: "/backyard/", title: "会客间", description: "留几句话与来客相谈",
    mark: "会客间", x: 1197, y: 474,
    hit: "M1145 447L1328 385L1536 432L1536 706L1190 686Z",
  },
  {
    subject: "bridge", href: "/friend/", title: "友链", description: "沿石桥拜访友人小站",
    mark: "友链", x: 850, y: 484,
    hit: "M740 582L831 488L974 467L1120 531L1142 636L896 716L691 679Z",
  },
  {
    subject: "hut", href: "/about/", title: "居士自序", description: "关于柳含知与寒柳别苑",
    mark: "居士自序", x: 1220, y: 262,
    hit: "M1174 171L1295 54L1495 48L1536 114V353L1209 376Z",
  },
  {
    subject: "boat", href: "/chores/", title: "别苑杂务", description: "行旅足迹与别苑修缮记",
    mark: "别苑杂务", x: 1277, y: 832,
    hit: "M916 760L1120 722L1351 778L1320 936L982 944L894 872Z",
  },
  {
    subject: "lotus", href: "/pond/", title: "临水选文", description: "按篇名与分类翻阅文章",
    mark: "临水选文", x: 743, y: 781,
    hit: "M552 744L856 697L902 790L876 888L983 971L835 1024H527Z",
  },
];

interface Chapter { title: string; description: string; subject: string }

// The other entrances in a chapter share its landmark. Never interpose a
// painting on individual articles, filtered requests or later result pages.
const chapters = new Map<string, Chapter>(
  places.filter(place => !place.standalone).map(place => [place.href, place])
);
for (const [href, subject, title, description] of [
  ["/garden/", "rocks", "花园小记", "认识文章之间的距离"],
  ["/chores/map/", "boat", "旅蚁足迹", "在地图上循访旧日行踪"],
  ["/chores/changelog/", "boat", "建站日志", "别苑历次修缮与添置"],
  ["/chores/heatmap/", "boat", "步履不停", "按月回看写作的日子"],
  ["/humanities-archive/", "pavilion", "人文十问", "听来客谈人生与所爱"],
  ["/blog/tags/", "library", "标签", "循关键词找一篇文章"],
  ["/blog/categories/", "library", "分类", "按主题翻阅别苑藏文"],
  ["/blog/archives/", "library", "归档", "循年月翻阅旧日文章"],
  ["/blog/search/", "library", "搜文", "检索别苑中的字句"],
]) chapters.set(href, { subject, title, description });

export function chapter(pathname: string): Chapter | undefined {
  return chapters.get(pathname.endsWith("/") ? pathname : pathname + "/");
}
