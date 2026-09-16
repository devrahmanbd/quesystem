import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: publicMetaFor("/about", {
        keywords: keywordsFor("/about"),
      title: "About — QUE by QUBICKLE",
      description: "We build calm tools for service businesses that care about craft.",
    }),
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content" className="que-marketing-page">
        {/* Hero */}
        <section className="pt-32 pb-16 lg:pt-40 lg:pb-24 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="section-container text-center">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance max-w-4xl mx-auto">
              We build calm tools for businesses that care about craft
            </h1>
            <p className="text-body-md text-[#374151] max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              QUE is a product of Qubickle, Inc. We believe software should stay out of your way so you can focus on delivering great service.
            </p>
          </div>
        </section>


        {/* Story & Mission */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
              <div>
                <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-8">Our Story</h2>
                <div className="prose text-body-md text-[#374151] space-y-6">
                  <p>
                    We started QUE because booking software is bloated, ugly, and slow. We watched appointment businesses juggle five different tools just to run a standard floor—one app for booking, another for deposits, a third for marketing, and a fourth for staff scheduling.
                  </p>
                  <p>
                    The result? Fragmented calendars, double-booked rooms, and endless phone tag.
                  </p>
                  <p>
                    We wanted one tool that handled the entire lifecycle—from the moment a client discovers your brand to the moment they walk out your door—without making owners think about software at all.
                  </p>
                </div>
              </div>
              <div className="bg-[#F9FAFB] rounded-[12px] p-8 border border-[#E5E7EB]">
                <h2 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-6">Our Values</h2>
                <ul className="space-y-6">
                  <li>
                    <h3 className="font-bold text-[#0A0A0A] mb-1">Calm over Chaos</h3>
                    <p className="text-[#374151] text-sm">Software should reduce anxiety, not create it.</p>
                  </li>
                  <li>
                    <h3 className="font-bold text-[#0A0A0A] mb-1">Clarity over Clutter</h3>
                    <p className="text-[#374151] text-sm">If you need a manual to use it, we designed it wrong.</p>
                  </li>
                  <li>
                    <h3 className="font-bold text-[#0A0A0A] mb-1">Craft over Growth</h3>
                    <p className="text-[#374151] text-sm">We build tools for businesses that care deeply about their work.</p>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Team & Careers */}
        <section className="section-padding bg-[#F9FAFB] border-t border-[#E5E7EB]">
          <div className="section-container text-center">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-6">Built by a small, distributed team</h2>
            <p className="text-[#374151] mb-12 max-w-2xl mx-auto">
              We're a tight-knit group of engineers, designers, and operators working asynchronously across the globe.
            </p>
            <div className="flex flex-wrap justify-center gap-8 mb-16">
              {[
                { initials: "DR", role: "Engineering" },
                { initials: "SJ", role: "Design" },
                { initials: "AM", role: "Operations" },
              ].map((member, i) => (
                <div key={i} className="flex flex-col items-center">
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center text-xl font-bold text-[#1877F2] border border-[#E5E7EB] mb-3 shadow-sm">
                    {member.initials}
                  </div>
                  <span className="text-sm font-bold text-[#0A0A0A]">{member.role}</span>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-[12px] p-8 border border-[#E5E7EB] max-w-2xl mx-auto">
              <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">We're always looking for great people</h3>
              <p className="text-[#374151] mb-6">If you care about craft and want to build calm software, we'd love to hear from you.</p>
              <a href="mailto:careers@qubickle.com" className="btn-secondary">View Open Roles</a>
            </div>
          </div>
        </section>

        {/* Contact & Legal */}
        <section className="section-padding bg-white border-t border-[#E5E7EB]">
          <div className="section-container">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
              <div>
                <h2 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-6">Get in touch</h2>
                <div className="space-y-4 text-[#374151]">
                  <p><strong>Support:</strong> support@qubickle.com</p>
                  <p><strong>Sales:</strong> sales@qubickle.com</p>
                  <p><strong>Press:</strong> press@qubickle.com</p>
                </div>
              </div>
              <div>
                <h2 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-6">Legal</h2>
                <ul className="space-y-4">
                  <li><Link to="/legal/privacy" className="text-[#1877F2] hover:underline font-bold">Privacy Policy</Link></li>
                  <li><Link to="/legal/terms" className="text-[#1877F2] hover:underline font-bold">Terms of Service</Link></li>
                  <li><Link to="/refund-policy" className="text-[#1877F2] hover:underline font-bold">Refund Policy</Link></li>
                  <li><Link to="/security" className="text-[#1877F2] hover:underline font-bold">Security</Link></li>
                </ul>
              </div>
            </div>
          </div>
        </section>

      </main>
      <QueSiteFooter />
    </div>
  );
}
