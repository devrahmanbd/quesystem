---- MODULE BookingAdmission ----
(*
  Model of QUE's create_public_booking_serialized admission protocol
  (migration 20260825190000): two pg_advisory_xact_locks taken in a FIXED
  order (quota, then slot), availability re-check inside the locks, single
  INSERT, locks released at COMMIT. TLC proves NoDoubleBooking for every
  interleaving of N concurrent clients.

  Correspondence to the RPC:
  - quotaLock = pg_advisory_xact_lock('que:quota:<company>:<YYYY-MM>')
  - slotLock  = pg_advisory_xact_lock('que:slot:<company>:<staff>:<date>')
  - Recheck   = is_booking_slot_available_authoritative re-check
  - Insert    = the single INSERT
  - Release   = COMMIT (transaction-scoped locks release)
  The RPC always takes quota before slot; the model keeps that order, so
  TLC's deadlock check also covers lock-ordering deadlock freedom.

  Bookings are a SEQUENCE of records, not a set: a set would make a
  double-booking unrepresentable and the invariant vacuous. The lock
  holder 0 means "free" (client ids start at 1).
*)

EXTENDS Integers, Sequences, FiniteSets, TLC

CONSTANTS Clients, Slots

(* --algorithm BookingAdmission
variables
  bookings = << >>;
  quotaLock = 0;
  slotLock = [s \in Slots |-> 0];

define
  BookedSlots == { bookings[i].slot : i \in DOMAIN bookings }
  SlotCount(s) == Cardinality({ i \in DOMAIN bookings : bookings[i].slot = s })
  NoDoubleBooking == \A s \in Slots : SlotCount(s) <= 1
  TypeOK == /\ \A i \in DOMAIN bookings : bookings[i].slot \in Slots /\ bookings[i].client \in Clients
            /\ quotaLock \in {0} \cup Clients
            /\ \A s \in Slots : slotLock[s] \in {0} \cup Clients
end define;

process Client \in Clients
  variables slot \in Slots;
begin
  AcquireQuota:
    await quotaLock = 0;
    quotaLock := self;
  AcquireSlot:
    await slotLock[slot] = 0;
    slotLock[slot] := self;
  Recheck:
    if slot \notin BookedSlots then
      Insert:
        bookings := Append(bookings, [client |-> self, slot |-> slot]);
    end if;
  Release:
    slotLock[slot] := 0;
    quotaLock := 0;
end process;
end algorithm; *)
\* BEGIN TRANSLATION (chksum(pcal) = "47cd68ad" /\ chksum(tla) = "c9b34d12")
VARIABLES bookings, quotaLock, slotLock, pc

(* define statement *)
BookedSlots == { bookings[i].slot : i \in DOMAIN bookings }
SlotCount(s) == Cardinality({ i \in DOMAIN bookings : bookings[i].slot = s })
NoDoubleBooking == \A s \in Slots : SlotCount(s) <= 1
TypeOK == /\ \A i \in DOMAIN bookings : bookings[i].slot \in Slots /\ bookings[i].client \in Clients
          /\ quotaLock \in {0} \cup Clients
          /\ \A s \in Slots : slotLock[s] \in {0} \cup Clients

VARIABLE slot

vars == << bookings, quotaLock, slotLock, pc, slot >>

ProcSet == (Clients)

Init == (* Global variables *)
        /\ bookings = << >>
        /\ quotaLock = 0
        /\ slotLock = [s \in Slots |-> 0]
        (* Process Client *)
        /\ slot \in [Clients -> Slots]
        /\ pc = [self \in ProcSet |-> "AcquireQuota"]

AcquireQuota(self) == /\ pc[self] = "AcquireQuota"
                      /\ quotaLock = 0
                      /\ quotaLock' = self
                      /\ pc' = [pc EXCEPT ![self] = "AcquireSlot"]
                      /\ UNCHANGED << bookings, slotLock, slot >>

AcquireSlot(self) == /\ pc[self] = "AcquireSlot"
                     /\ slotLock[slot[self]] = 0
                     /\ slotLock' = [slotLock EXCEPT ![slot[self]] = self]
                     /\ pc' = [pc EXCEPT ![self] = "Recheck"]
                     /\ UNCHANGED << bookings, quotaLock, slot >>

Recheck(self) == /\ pc[self] = "Recheck"
                 /\ IF slot[self] \notin BookedSlots
                       THEN /\ pc' = [pc EXCEPT ![self] = "Insert"]
                       ELSE /\ pc' = [pc EXCEPT ![self] = "Release"]
                 /\ UNCHANGED << bookings, quotaLock, slotLock, slot >>

Insert(self) == /\ pc[self] = "Insert"
                /\ bookings' = Append(bookings, [client |-> self, slot |-> slot[self]])
                /\ pc' = [pc EXCEPT ![self] = "Release"]
                /\ UNCHANGED << quotaLock, slotLock, slot >>

Release(self) == /\ pc[self] = "Release"
                 /\ slotLock' = [slotLock EXCEPT ![slot[self]] = 0]
                 /\ quotaLock' = 0
                 /\ pc' = [pc EXCEPT ![self] = "Done"]
                 /\ UNCHANGED << bookings, slot >>

Client(self) == AcquireQuota(self) \/ AcquireSlot(self) \/ Recheck(self)
                   \/ Insert(self) \/ Release(self)

(* Allow infinite stuttering to prevent deadlock on termination. *)
Terminating == /\ \A self \in ProcSet: pc[self] = "Done"
               /\ UNCHANGED vars

Next == (\E self \in Clients: Client(self))
           \/ Terminating

Spec == Init /\ [][Next]_vars

Termination == <>(\A self \in ProcSet: pc[self] = "Done")

\* END TRANSLATION 
====
