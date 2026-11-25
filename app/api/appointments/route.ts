import { z } from "zod";
import { professionals } from "@/lib/demo-content";

export const runtime = "nodejs";

const bookingSchema = z.object({
  professionalId: z.string().min(1).max(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(["10:00 AM", "11:30 AM", "2:00 PM", "4:30 PM"]),
  type: z.enum(["Video consultation", "Audio consultation", "Messaging session"]),
});

// Process-local collision guard for a single-server demonstration only.
const reservedSlots = new Set<string>();

export async function POST(request: Request) {
  const parsed = bookingSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Booking details are invalid." }, { status: 400 });
  const { professionalId, date, slot } = parsed.data;
  const professional = professionals.find((item) => item.id === professionalId);
  if (!professional) return Response.json({ error: "Demo professional not found." }, { status: 404 });
  const dateValue = new Date(`${date}T00:00:00+05:30`);
  const todayValue = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
  if (Number.isNaN(dateValue.getTime()) || dateValue < todayValue) return Response.json({ error: "Please choose a future date." }, { status: 400 });
  const key = `${professionalId}:${date}:${slot}`;
  if (reservedSlots.has(key)) return Response.json({ error: "That demo time was just reserved. Please choose another slot." }, { status: 409 });
  reservedSlots.add(key);
  return Response.json({ id: `DEMO-${crypto.randomUUID()}`, status: "reserved-demo" }, { status: 201 });
}