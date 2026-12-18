import { notFound } from "next/navigation";
import { FamilyBoard, type FamilyItem, type FamilyList, type FamilyPerson } from "@/components/family/FamilyBoard";
import { FamilySampleSettings } from "./FamilySampleSettings";

export const metadata = { title: "Family board (sample)" };
export const dynamic = "force-dynamic";

/**
 * The family board filled with made-up tasks, for screenshots and design review on
 * preview deploys only (no sign-in, nothing saved). Production returns 404.
 */
export default async function FamilySample({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  if ((await searchParams).view === "settings") return <FamilySampleSettings />;

  const now = new Date();
  // Sample times are read back in the viewer's own zone; screenshots are taken in a UTC browser.
  const at = (day: number, h: number, m = 0) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day, h, m)).toISOString();
  const ymd = (day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  let n = 0;
  const todo = (owner: string, title: string, day: number | null, h = 9, done = false): FamilyItem => ({
    id: `t${n++}`,
    title,
    owner,
    start: null,
    end: null,
    due: day === null ? null : at(day, h),
    done,
    private: false,
  });
  const ev = (owner: string, title: string, day: number, h: number, len = 1): FamilyItem => ({
    id: `e${n++}`,
    title,
    owner,
    start: at(day, h),
    end: at(day, h + len),
    due: null,
    done: false,
    private: false,
  });
  const svg = (a: string, b: string, c: string) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><circle cx="1180" cy="300" r="120" fill="#fff6" /><path d="M0 700 Q400 520 800 690 T1600 640 V900 H0Z" fill="${c}"/></svg>`)}`;

  const people: FamilyPerson[] = [
    {
      id: "me",
      me: true,
      name: "Nathan",
      todos: [todo("me", "Send Openthink emails", 0, 10), todo("me", "Call Dad", 0, 16, true), todo("me", "Book monastery stay", 1), todo("me", "Water the plants", 2)],
      events: [ev("me", "Coworking", 0, 13, 2), ev("me", "AI meetup", 2, 18, 2), ev("me", "Wu Dao class", 4, 19)],
      meals: { [ymd(0)]: "Lentil soup", [ymd(2)]: "Tacos" },
      kitchen: [
        { id: "k1", name: "Oat milk", status: "low" },
        { id: "k2", name: "Eggs", status: "plenty" },
        { id: "k3", name: "Coffee", status: "out" },
        { id: "k4", name: "Rice", status: "plenty" },
      ],
      photos: [
        { id: "p1", name: "Forest", src: "/design/bg-forest-wide.jpg" },
        { id: "p2", name: "Sunset", src: svg("#f6c48b", "#e07a5f", "#3d405b") },
      ],
    },
    {
      id: "tif",
      me: false,
      name: "Tiffany",
      todos: [todo("tif", "Pick up prescription", 0, 12), todo("tif", "Baby shower guest list", 1), todo("tif", "Return library books", 3)],
      events: [ev("tif", "Yoga", 1, 8), ev("tif", "Dinner with Sam", 3, 19, 2)],
      meals: { [ymd(1)]: "Pasta night", [ymd(4)]: "Leftovers" },
      kitchen: [{ id: "k5", name: "Spinach", status: "low" }],
      photos: [{ id: "p3", name: "Sea", src: svg("#a8dadc", "#457b9d", "#1d3557") }],
    },
    {
      id: "mom",
      me: false,
      name: "Mom",
      todos: [todo("mom", "Order Chicago snacks", 1), todo("mom", "Doctor forms", 2, 9, true)],
      events: [ev("mom", "Book club", 2, 14)],
      meals: { [ymd(5)]: "Roast chicken" },
      kitchen: [],
      photos: [],
    },
    {
      id: "dad",
      me: false,
      name: "Dad",
      todos: [todo("dad", "Walk", 0, 11), todo("dad", "Fix the gate latch", 3)],
      events: [ev("dad", "Physio", 1, 10)],
      meals: {},
      kitchen: [],
      photos: [],
    },
  ];
  const lists: FamilyList[] = [
    { id: "l1", title: "Groceries", owner: "me", items: [{ id: "i1", title: "Oat milk" }, { id: "i2", title: "Coffee" }, { id: "i3", title: "Lemons" }] },
    { id: "l2", title: "Chicago trip", owner: "mom", items: [{ id: "i4", title: "Gifts for cousins" }, { id: "i5", title: "Chargers" }] },
  ];
  return <FamilyBoard people={people} lists={lists} />;
}
