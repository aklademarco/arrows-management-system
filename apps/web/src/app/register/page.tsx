import Link from "next/link";
import {
  RegistrationForm,
  type RegistrationDepartment,
} from "./registration-form";

export const metadata = {
  title: "Register | Arrows Church",
  description: "Create an Arrows Church member account.",
};

async function getRegistrationDepartments(): Promise<{
  departments: RegistrationDepartment[];
  unavailable: boolean;
}> {
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

  try {
    const response = await fetch(apiUrl + "/auth/registration-departments", {
      cache: "no-store",
    });
    if (!response.ok) return { departments: [], unavailable: true };

    const body = (await response.json()) as {
      data?: RegistrationDepartment[];
    };
    return {
      departments: Array.isArray(body.data) ? body.data : [],
      unavailable: !Array.isArray(body.data),
    };
  } catch {
    return { departments: [], unavailable: true };
  }
}

export default async function RegisterPage() {
  const { departments, unavailable } = await getRegistrationDepartments();
  return (
    <main className="auth-shell min-h-screen bg-[radial-gradient(circle_at_top_left,#eadcff,transparent_36%),linear-gradient(135deg,#f8fafc,#f7f2ff)] px-5 py-10 sm:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl shadow-[#240046]/10 lg:grid-cols-[0.85fr_1.15fr]">
        <section className="bg-[#240046] p-8 text-white sm:p-12">
          <Link className="inline-flex items-center gap-3 font-semibold" href="/">
            Love Community Chapel Youth Ministry-Arrows
          </Link>
          <div className="mt-20">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">
              Member registration
            </p>
            <h1 className="mt-4 text-4xl font-bold leading-tight">
              Serve, grow, and stay connected.
            </h1>
            <p className="mt-5 max-w-sm leading-7 text-[#eadcff]">
              Create your member account to access attendance, events,
              departments, and your service history.
            </p>
          </div>
        </section>
        <section className="p-7 sm:p-12">
          <RegistrationForm
            departments={departments}
            departmentsUnavailable={unavailable}
          />
        </section>
      </div>
    </main>
  );
}
