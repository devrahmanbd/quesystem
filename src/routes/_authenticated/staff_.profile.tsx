import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { TeamShell } from "@/components/team-shell";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getMyStaffProfile, updateMyStaffProfile } from "@/lib/staff-portal.functions";

export const Route = createFileRoute("/_authenticated/staff_/profile")({
  component: StaffProfilePage,
  head: () => ({ meta: [{ title: "My Profile | QUE" }] }),
});

const profileKey = ["my-staff-profile"];
type StaffProfile = NonNullable<Awaited<ReturnType<typeof getMyStaffProfile>>>;

function StaffProfilePage() {
  const read = useServerFn(getMyStaffProfile);
  const { user } = Route.useRouteContext() as { user: { id: string; email?: string } | null };
  const email = user && "email" in user ? user.email : undefined;
  const profile = useQuery({
    queryKey: profileKey,
    queryFn: () => read(),
    staleTime: 60_000,
  });

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4" aria-labelledby="my-profile-title">
        <h1 id="my-profile-title" className="workspace-page-title">
          Profile
        </h1>
        {profile.isPending ? (
          <p role="status">Loading your profile…</p>
        ) : profile.isError ? (
          <div role="alert">
            <p>Your staff profile could not be loaded.</p>
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              onClick={() => void profile.refetch()}
            >
              Try again
            </button>
          </div>
        ) : profile.data ? (
          <ProfileForm key={profile.data.id} profile={profile.data} email={email} />
        ) : (
          <p>This page requires a linked staff profile.</p>
        )}
      </section>
    </TeamShell>
  );
}

function ProfileForm({ profile, email }: { profile: StaffProfile; email?: string }) {
  const update = useServerFn(updateMyStaffProfile);
  const queryClient = useQueryClient();
  const [name, setName] = useState(profile.display_name);
  const [title, setTitle] = useState(profile.title ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const dirty =
    name.trim() !== profile.display_name ||
    title.trim() !== (profile.title ?? "") ||
    bio.trim() !== (profile.bio ?? "");
  const save = useMutation({
    mutationFn: () =>
      update({
        data: { display_name: name.trim(), title: title.trim() || null, bio: bio.trim() || null },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileKey });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dirty && name.trim() && !save.isPending) save.mutate();
  }

  return (
    <form
      onSubmit={submit}
      className="max-w-3xl space-y-4 rounded-lg border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <h2 className="font-medium [overflow-wrap:anywhere]">{profile.display_name}</h2>
          <p className="text-sm text-muted-foreground">{profile.company?.name}</p>
        </div>
        <button
          type="submit"
          className="workspace-button workspace-button--primary"
          disabled={!dirty || !name.trim() || save.isPending}
        >
          {save.isPending ? "Saving…" : "Save profile"}
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Full name
          <Input
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            maxLength={120}
            required
            disabled={save.isPending}
          />
        </label>
        <div className="grid gap-1 text-sm">
          <label className="grid gap-1">
            Work email
            <Input
              type="email"
              value={email ?? ""}
              readOnly
              aria-describedby="profile-email-note"
            />
          </label>
          <p className="text-muted-foreground" id="profile-email-note">
            This is the email for your QUE account.
          </p>
        </div>
        <label className="grid gap-1 text-sm">
          Title
          <Input
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            maxLength={120}
            disabled={save.isPending}
          />
        </label>
        <label className="grid gap-1 text-sm md:col-span-2">
          Bio
          <Textarea
            value={bio}
            onChange={(event) => setBio(event.currentTarget.value)}
            maxLength={1000}
            disabled={save.isPending}
          />
        </label>
      </div>
      {save.isError && <p role="alert">Your profile could not be saved. Try again.</p>}
      {save.isSuccess && !dirty && <p role="status">Profile saved.</p>}
    </form>
  );
}
