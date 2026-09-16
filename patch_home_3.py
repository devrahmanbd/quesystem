with open("src/routes/index.tsx", "r") as f:
    content = f.read()

part_2_code = """
        {/* Roles */}
        <section className="section-padding bg-[#0A0A0A] text-white">
          <div className="section-container">
            <div className="mb-16 md:text-center mx-auto max-w-2xl">
              <h2 className="font-display text-display-md font-bold text-white mb-4">
                One platform. Three perfect views.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#171717] rounded-[12px] p-8 border border-white/10">
                <h3 className="font-display text-title-lg font-bold text-white mb-4">For Owners</h3>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-[#1877F2] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Complete floor visibility</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#1877F2] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Revenue and payout tracking</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#1877F2] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Staff schedule controls</span>
                  </li>
                </ul>
              </div>
              <div className="bg-[#171717] rounded-[12px] p-8 border border-white/10">
                <h3 className="font-display text-title-lg font-bold text-white mb-4">For Staff</h3>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-[#10B981] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Personal calendar view</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#10B981] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Client intake notes</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#10B981] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Block personal time</span>
                  </li>
                </ul>
              </div>
              <div className="bg-[#171717] rounded-[12px] p-8 border border-white/10">
                <h3 className="font-display text-title-lg font-bold text-white mb-4">For Clients</h3>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-[#E11D48] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Frictionless self-booking</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#E11D48] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Secure payment portal</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#E11D48] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Automated SMS reminders</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Teaser */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container">
            <div className="mx-auto max-w-2xl text-center mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance mb-4">
                Simple, predictable pricing
              </h2>
              <p className="text-body-md text-[#374151]">
                No per-booking fees. No hidden limits. Just one flat monthly rate for your entire team.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="card-base flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Solo</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">For independent professionals just starting out.</p>
                  <div className="mb-6"><span className="font-data text-3xl font-bold text-[#0A0A0A]">$29</span><span className="text-[#6B7280]">/mo</span></div>
                </div>
                <Link to="/pricing" className="btn-secondary w-full text-center">See Plan</Link>
              </div>
              <div className="card-calm flex flex-col justify-between relative shadow-md scale-100 md:scale-105 z-10">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                   <span className="badge-calm shadow-sm bg-white">Most Popular</span>
                </div>
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Floor</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">For growing teams managing a busy floor.</p>
                  <div className="mb-6"><span className="font-data text-3xl font-bold text-[#0A0A0A]">$79</span><span className="text-[#6B7280]">/mo</span></div>
                </div>
                <Link to="/pricing" className="btn-primary w-full text-center">See Plan</Link>
              </div>
              <div className="card-base flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Multi-Location</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">For enterprises managing multiple storefronts.</p>
                  <div className="mb-6"><span className="font-data text-3xl font-bold text-[#0A0A0A]">$199</span><span className="text-[#6B7280]">/mo</span></div>
                </div>
                <Link to="/pricing" className="btn-secondary w-full text-center">See Plan</Link>
              </div>
            </div>
          </div>
        </section>

        {/* Testimonials */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-8 rounded-[12px] bg-[#F9FAFB] border border-[#E5E7EB]">
                <div className="flex gap-1 mb-4 text-[#F59E0B]">
                   {[1,2,3,4,5].map(i => <span key={i}>★</span>)}
                </div>
                <p className="text-[#374151] mb-6 text-lg">"We stopped playing phone tag entirely. The automation handles 90% of our scheduling flow now."</p>
                <div>
                   <p className="font-bold text-[#0A0A0A]">Sarah J.</p>
                   <p className="text-sm text-[#6B7280]">Owner, Glow Medspa</p>
                </div>
              </div>
              <div className="p-8 rounded-[12px] bg-[#FFF5F6] border border-[#FFE4E8]">
                <div className="flex gap-1 mb-4 text-[#F59E0B]">
                   {[1,2,3,4,5].map(i => <span key={i}>★</span>)}
                </div>
                <p className="text-[#374151] mb-6 text-lg">"The ability to collect deposits upfront practically eliminated our no-shows overnight."</p>
                <div>
                   <p className="font-bold text-[#0A0A0A]">Michael T.</p>
                   <p className="text-sm text-[#6B7280]">Director, Elite Salons</p>
                </div>
              </div>
              <div className="p-8 rounded-[12px] bg-[#F9FAFB] border border-[#E5E7EB]">
                <div className="flex gap-1 mb-4 text-[#F59E0B]">
                   {[1,2,3,4,5].map(i => <span key={i}>★</span>)}
                </div>
                <p className="text-[#374151] mb-6 text-lg">"Moving from Acuity to QUE was seamless. Our booking page looks professional and on-brand."</p>
                <div>
                   <p className="font-bold text-[#0A0A0A]">Elena R.</p>
                   <p className="text-sm text-[#6B7280]">Independent Specialist</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container max-w-[800px]">
            <div className="mb-12 text-center">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-4">
                Straight Answers
              </h2>
            </div>

            <div className="space-y-4">
              {[
                {q: "Can I migrate my existing appointments?", a: "Yes. Our support team can assist you in importing appointments and client records from Calendly, Acuity, and others."},
                {q: "Are there per-booking fees?", a: "No. You pay a flat monthly rate. The only additional costs are standard Stripe processing fees if you collect payments."},
                {q: "Can my staff have their own logins?", a: "Yes. All plans except Solo include staff accounts with granular role-based permissions."}
              ].map((faq, i) => (
                <details key={i} className="group border border-[#E5E7EB] bg-white rounded-[8px] overflow-hidden">
                  <summary className="flex justify-between items-center font-bold text-[#0A0A0A] cursor-pointer p-6 list-none hover:bg-[#F9FAFB]">
                    {faq.q}
                    <span className="transition group-open:rotate-180">
                       ↓
                    </span>
                  </summary>
                  <div className="p-6 pt-0 text-[#374151]">
                    {faq.a}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="section-padding bg-[#FFF5F6] border-y border-[#FFE4E8]">
          <div className="section-container text-center">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-6">
              Ready to take back your time?
            </h2>
            <p className="text-[#374151] mb-8 text-lg max-w-xl mx-auto">
              Join the hundreds of appointment businesses that have simplified their floor with QUE.
            </p>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
              <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                Start 14-Day Free Trial
              </Link>
            </div>
          </div>
        </section>
"""

content = content.replace("{/* CONTENT_ANCHOR_2 */}", part_2_code)

with open("src/routes/index.tsx", "w") as f:
    f.write(content)

print("index.tsx updated with Content part 2.")
