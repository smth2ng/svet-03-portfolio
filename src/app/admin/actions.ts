"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { configured, database, isAdmin } from "@/lib/supabase";
export async function login(form: FormData) {
  if (!configured()) redirect("/admin/login?error=config");
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string" ||
      !email.includes("@") || email.length > 254 || !password || password.length > 256)
    redirect("/admin/login?error=auth");
  const db = await database();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error || !(await isAdmin())) {
    await db.auth.signOut();
    redirect("/admin/login?error=auth");
  }
  redirect("/admin");
}
export async function logout() {
  if (!configured()) redirect("/admin/login");
  const db = await database();
  await db.auth.signOut();
  redirect("/admin/login");
}
export async function updateBooking(form: FormData) {
  if (!(await isAdmin())) redirect("/admin/login");
  const id = form.get("id");
  const status = form.get("status");
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      (status !== "confirmed" && status !== "rejected")) redirect("/admin?error=update");
  const db = await database();
  const { error } = await db.rpc("change_booking", { booking_id: id, new_status: status });
  if (error) redirect("/admin?error=update");
  revalidatePath("/admin");
}
export async function clearBookings(form: FormData) {
  if (!(await isAdmin())) redirect("/admin/login");
  if (form.get("confirm") !== "DELETE") redirect("/admin?error=confirm");
  const db = await database();
  const { error } = await db.rpc("clear_demo_bookings");
  if (error) redirect("/admin?error=clear");
  revalidatePath("/admin");
}
