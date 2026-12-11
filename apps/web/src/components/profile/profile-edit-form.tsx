import Link from "next/link";
import type { ReactNode } from "react";
import { FiX } from "react-icons/fi";

import type { OwnProfile } from "@/lib/own-profile";
import type { PhotoResult } from "@/lib/profile-photo";

import { ProfilePhotoEditor } from "./profile-photo-editor";

/**
 * The "Edit profile" screen shared by every portal. Each portal passes its own
 * Server Actions; the field names are the same for all of them.
 */
export function ProfileEditForm({
  profile,
  closeHref,
  saveAction,
  uploadPhotoAction,
  removePhotoAction,
}: {
  profile: OwnProfile;
  closeHref: string;
  saveAction: (formData: FormData) => void | Promise<void>;
  uploadPhotoAction: (imageData: string) => Promise<PhotoResult>;
  removePhotoAction: () => Promise<PhotoResult>;
}) {
  const name = `${profile.firstName} ${profile.lastName}`;
  return (
    <main className="mx-auto min-h-screen w-full max-w-[600px] bg-white pb-24 text-slate-900 sm:border-x sm:border-slate-200 lg:pb-8">
      <form action={saveAction}>
        <header className="sticky top-0 z-20 flex h-[53px] items-center gap-6 bg-white/90 px-2 backdrop-blur-md">
          <Link
            aria-label="Close without saving"
            className="grid size-9 place-items-center rounded-full text-xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-black"
            href={closeHref}
          >
            <FiX aria-hidden />
          </Link>
          <h1 className="flex-1 text-xl font-bold">Edit profile</h1>
          <button
            className="composer-primary mr-2 h-8 rounded-full bg-black px-4 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            type="submit"
          >
            Save
          </button>
        </header>

        <div
          aria-hidden
          className="aspect-[3/1] max-h-[200px] w-full bg-[linear-gradient(135deg,#1c1726_0%,#3b1d5a_55%,#6b21a8_100%)]"
        />
        <div className="-mt-[42px] px-4 sm:-mt-[67px]">
          <ProfilePhotoEditor
            currentPhoto={profile.profilePhotoUrl ?? null}
            name={name}
            removeAction={removePhotoAction}
            uploadAction={uploadPhotoAction}
          />
        </div>

        <div className="space-y-4 px-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <Field label="First name">
              <input
                autoComplete="given-name"
                className={inputClass}
                defaultValue={profile.firstName}
                name="firstName"
                required
              />
            </Field>
            <Field label="Last name">
              <input
                autoComplete="family-name"
                className={inputClass}
                defaultValue={profile.lastName}
                name="lastName"
                required
              />
            </Field>
          </div>
          <Field label="Other names">
            <input
              className={inputClass}
              defaultValue={profile.otherNames ?? ""}
              name="otherNames"
            />
          </Field>
          <Field hint="Up to 300 characters." label="Bio">
            <textarea
              className={`${inputClass} min-h-24 resize-y`}
              defaultValue={profile.directoryBio ?? ""}
              maxLength={300}
              name="directoryBio"
              placeholder="Share a little about yourself with your church family."
            />
          </Field>
          <Field label="Occupation">
            <input
              autoComplete="organization-title"
              className={inputClass}
              defaultValue={profile.occupation ?? ""}
              maxLength={120}
              name="occupation"
              placeholder="e.g. Teacher, Nurse, Student"
            />
          </Field>
          <Field hint="Separate skills with commas." label="Skills">
            <input
              className={inputClass}
              defaultValue={profile.skills.join(", ")}
              name="skills"
              placeholder="Photography, singing, teaching"
            />
          </Field>
          <Field
            hint="Others only see the day and month."
            label="Date of birth"
          >
            <input
              className={inputClass}
              defaultValue={profile.dateOfBirth ?? ""}
              name="dateOfBirth"
              required
              type="date"
            />
          </Field>
        </div>

        <SectionTitle>Contact and address</SectionTitle>
        <div className="space-y-4 px-4">
          <Field hint="Contact the church office to change it." label="Email">
            <input
              className={`${inputClass} text-slate-500`}
              defaultValue={profile.email}
              readOnly
            />
          </Field>
          <Field label="Phone">
            <input
              autoComplete="tel"
              className={inputClass}
              defaultValue={profile.phone ?? ""}
              name="phone"
              placeholder="024 123 4567"
              type="tel"
            />
          </Field>
          <Field label="Home address">
            <input
              autoComplete="street-address"
              className={inputClass}
              defaultValue={profile.homeAddress ?? ""}
              maxLength={300}
              name="homeAddress"
              placeholder="e.g. Adenta, Accra"
            />
          </Field>
          <Field label="Closest landmark">
            <input
              className={inputClass}
              defaultValue={profile.closestLandmark ?? ""}
              maxLength={200}
              name="closestLandmark"
              placeholder="e.g. Near Adenta Market"
            />
          </Field>
        </div>

        <SectionTitle>Privacy</SectionTitle>
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          <Toggle
            defaultChecked={profile.directoryVisible}
            description="Let church members find you in the directory."
            label="Show me in the church directory"
            name="directoryVisible"
          />
          <Toggle
            defaultChecked={profile.directoryPhoneVisible}
            description="Show your number on your directory card."
            label="Show my phone number"
            name="directoryPhoneVisible"
          />
        </div>

        <div className="px-4 py-6">
          <button
            className="composer-primary h-12 w-full rounded-full bg-black text-[15px] font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            type="submit"
          >
            Save
          </button>
        </div>
      </form>
    </main>
  );
}

const inputClass =
  "w-full bg-transparent text-[17px] text-slate-900 outline-none placeholder:text-slate-400";

/** A labelled box that highlights as a whole while its input has focus. */
function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block rounded-md border border-slate-300 px-3 pb-1.5 pt-2 transition focus-within:border-slate-900 focus-within:ring-1 focus-within:ring-slate-900">
        <span className="block text-[13px] text-slate-500">{label}</span>
        {children}
      </label>
      {hint ? (
        <p className="mt-1 px-1 text-[13px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="px-4 pb-3 pt-8 text-[17px] font-semibold">{children}</h2>
  );
}

function Toggle({
  name,
  label,
  description,
  defaultChecked,
}: {
  name: string;
  label: string;
  description: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-4 px-4 py-3 hover:bg-slate-50">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{label}</span>
        <span className="block text-[13px] text-slate-500">{description}</span>
      </span>
      <input
        className="peer sr-only"
        defaultChecked={defaultChecked}
        name={name}
        type="checkbox"
      />
      <span
        aria-hidden
        className="profile-toggle relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-black peer-focus-visible:ring-2 peer-focus-visible:ring-black peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"
      />
    </label>
  );
}
