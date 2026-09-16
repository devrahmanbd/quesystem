with open("src/routes/index.tsx", "r") as f:
    content = f.read()

part_1_code = """
        {/* Social Proof Bar */}
        <section className="border-y border-[#E5E7EB] bg-[#F9FAFB] py-12">
          <div className="section-container">
            <p className="mb-8 text-center text-sm font-semibold uppercase tracking-wider text-[#6B7280]">
              Trusted by leading appointment businesses
            </p>
            <div className="flex flex-wrap items-center justify-center gap-12 opacity-70 grayscale transition-all duration-300 hover:grayscale-0">
               {/* Dummy Logos */}
               <div className="h-8 w-24 bg-[#E5E7EB] rounded" />
               <div className="h-8 w-32 bg-[#E5E7EB] rounded" />
               <div className="h-8 w-20 bg-[#E5E7EB] rounded" />
               <div className="h-8 w-28 bg-[#E5E7EB] rounded" />
            </div>
          </div>
        </section>

        {/* Problem Statement */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="mx-auto max-w-2xl text-center mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance">
                Stop no-shows. Fill every treatment room.
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="card-calm text-center">
                <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm text-[#E11D48]">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">Missed Appointments</h3>
                <p className="text-body-md text-[#374151]">No-shows cost you thousands. We collect deposits and send automated reminders to guarantee attendance.</p>
              </div>
              <div className="card-base text-center">
                <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#F9FAFB] shadow-sm text-[#1877F2]">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">Double Bookings</h3>
                <p className="text-body-md text-[#374151]">Say goodbye to calendar conflicts. Real-time sync ensures your floor is perfectly scheduled.</p>
              </div>
              <div className="card-base text-center">
                <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#F9FAFB] shadow-sm text-[#1877F2]">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">Admin Chaos</h3>
                <p className="text-body-md text-[#374151]">Stop playing phone tag. Let clients self-book 24/7 while you focus on delivering great service.</p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container">
            <div className="mx-auto max-w-2xl text-center mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance">
                From setup to fully booked in minutes
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="relative">
                <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white font-bold text-lg">1</div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">Setup Services</h3>
                <p className="text-body-md text-[#374151]">Define your treatments, staff schedules, and deposit rules in our visual builder.</p>
                <div className="hidden md:block absolute top-5 left-14 right-4 h-[2px] bg-[#E5E7EB]" />
              </div>
              <div className="relative">
                <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white font-bold text-lg">2</div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">Sync Calendars</h3>
                <p className="text-body-md text-[#374151]">Connect Google or Outlook. We automatically block out busy time across all staff.</p>
                <div className="hidden md:block absolute top-5 left-14 right-4 h-[2px] bg-[#E5E7EB]" />
              </div>
              <div className="relative">
                <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white font-bold text-lg">3</div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">Grow Revenue</h3>
                <p className="text-body-md text-[#374151]">Embed your booking page and watch your calendar fill up with committed clients.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance mb-4">
                Everything your floor needs
              </h2>
              <p className="text-body-md text-[#374151] max-w-2xl">
                A complete toolkit to manage schedules, payments, and client communications without jumping between five different apps.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Large Feature */}
              <div className="md:col-span-8 rounded-[12px] bg-[#F9FAFB] border border-[#E5E7EB] p-8 overflow-hidden relative min-h-[400px]">
                <div className="relative z-10 w-full md:w-1/2 mb-8">
                  <div className="badge-neutral mb-4">Unified Calendar</div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">See your entire floor at a glance</h3>
                  <p className="text-[#374151]">Color-coded statuses, drag-and-drop rescheduling, and instant gap-filling. Your front desk will love it.</p>
                </div>
                {/* Mock screenshot */}
                <div className="absolute right-[-10%] bottom-[-10%] w-[70%] h-[80%] bg-white rounded-tl-[12px] shadow-lg border border-[#E5E7EB] p-4 flex flex-col gap-2 opacity-90">
                   <div className="flex gap-2 mb-2"><div className="w-1/4 h-8 bg-[#F9FAFB] rounded" /><div className="w-3/4 h-8 bg-[#F9FAFB] rounded" /></div>
                   <div className="flex-1 bg-[#1877F2]/10 rounded border-l-4 border-[#1877F2] p-2"><div className="w-20 h-3 bg-[#0A0A0A] rounded mb-2" /><div className="w-16 h-2 bg-[#6B7280] rounded" /></div>
                   <div className="flex-1 bg-white rounded border border-[#E5E7EB] p-2 opacity-50" />
                </div>
              </div>

              {/* Smaller Feature 1 */}
              <div className="md:col-span-4 rounded-[12px] bg-[#FFF5F6] border border-[#FFE4E8] p-8 flex flex-col justify-between">
                <div>
                  <div className="badge-calm mb-4">Payments</div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Upfront Deposits</h3>
                  <p className="text-[#374151]">Require card on file or partial deposits to secure high-value time slots.</p>
                </div>
                <div className="mt-8 bg-white p-4 rounded-[8px] shadow-sm border border-[#FFE4E8]">
                  <div className="flex justify-between items-center"><span className="font-bold text-[#0A0A0A]">$50.00</span><span className="text-xs text-[#6B7280]">Deposit Required</span></div>
                </div>
              </div>

              {/* Smaller Feature 2 */}
              <div className="md:col-span-4 rounded-[12px] bg-white border border-[#E5E7EB] p-8">
                <div className="badge-neutral mb-4">Automations</div>
                <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Smart Reminders</h3>
                <p className="text-[#374151] mb-6">SMS and email sequences that reduce no-shows by up to 80%.</p>
                <div className="space-y-2">
                  <div className="h-8 bg-[#F9FAFB] rounded flex items-center px-3"><div className="h-2 w-24 bg-[#1877F2] rounded" /></div>
                  <div className="h-8 bg-[#F9FAFB] rounded flex items-center px-3 opacity-70"><div className="h-2 w-32 bg-[#10B981] rounded" /></div>
                </div>
              </div>

              {/* Smaller Feature 3 */}
              <div className="md:col-span-4 rounded-[12px] bg-white border border-[#E5E7EB] p-8">
                <div className="badge-neutral mb-4">Builder</div>
                <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Custom Pages</h3>
                <p className="text-[#374151]">Build beautiful, on-brand booking pages without writing code.</p>
              </div>

              {/* Smaller Feature 4 */}
              <div className="md:col-span-4 rounded-[12px] bg-white border border-[#E5E7EB] p-8">
                <div className="badge-neutral mb-4">Staff</div>
                <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Role Permissions</h3>
                <p className="text-[#374151]">Control who sees what. Keep financial data private to owners.</p>
              </div>
            </div>
          </div>
        </section>
"""

content = content.replace("{/* CONTENT_ANCHOR_1 */}", part_1_code)

with open("src/routes/index.tsx", "w") as f:
    f.write(content)

print("index.tsx updated with Content part 1.")
