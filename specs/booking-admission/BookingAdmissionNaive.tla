---- MODULE BookingAdmissionNaive ----
(*
  NEGATIVE CONTROL for BookingAdmission.tla: the same admission flow with
  the advisory locks REMOVED and an explicit interleaving gap between the
  availability check and the insert (check-then-insert without
  serialization). TLC MUST report a NoDoubleBooking violation: two clients
  can both pass the check before either inserts.

  If this spec ever passes, the model has lost its discriminating power
  and the main spec's green result means nothing. check.sh asserts the
  violation is found.
*)

EXTENDS Integers, Sequences, FiniteSets, TLC

CONSTANTS Clients, Slots

(* --algorithm BookingAdmissionNaive
variables
  bookings = << >>;

define
  BookedSlots == { bookings[i].slot : i \in DOMAIN bookings }
  SlotCount(s) == Cardinality({ i \in DOMAIN bookings : bookings[i].slot = s })
  NoDoubleBooking == \A s \in Slots : SlotCount(s) <= 1
  TypeOK == \A i \in DOMAIN bookings : bookings[i].slot \in Slots /\ bookings[i].client \in Clients
end define;

process Client \in Clients
  variables slot \in Slots;
begin
  Check:
    if slot \notin BookedSlots then
      Gap:
        skip;
      Insert:
        bookings := Append(bookings, [client |-> self, slot |-> slot]);
    end if;
end process;
end algorithm; *)
\* BEGIN TRANSLATION (chksum(pcal) = "ab9aee08" /\ chksum(tla) = "2d2950ea")
VARIABLES bookings, pc

(* define statement *)
BookedSlots == { bookings[i].slot : i \in DOMAIN bookings }
SlotCount(s) == Cardinality({ i \in DOMAIN bookings : bookings[i].slot = s })
NoDoubleBooking == \A s \in Slots : SlotCount(s) <= 1
TypeOK == \A i \in DOMAIN bookings : bookings[i].slot \in Slots /\ bookings[i].client \in Clients

VARIABLE slot

vars == << bookings, pc, slot >>

ProcSet == (Clients)

Init == (* Global variables *)
        /\ bookings = << >>
        (* Process Client *)
        /\ slot \in [Clients -> Slots]
        /\ pc = [self \in ProcSet |-> "Check"]

Check(self) == /\ pc[self] = "Check"
               /\ IF slot[self] \notin BookedSlots
                     THEN /\ pc' = [pc EXCEPT ![self] = "Gap"]
                     ELSE /\ pc' = [pc EXCEPT ![self] = "Done"]
               /\ UNCHANGED << bookings, slot >>

Gap(self) == /\ pc[self] = "Gap"
             /\ TRUE
             /\ pc' = [pc EXCEPT ![self] = "Insert"]
             /\ UNCHANGED << bookings, slot >>

Insert(self) == /\ pc[self] = "Insert"
                /\ bookings' = Append(bookings, [client |-> self, slot |-> slot[self]])
                /\ pc' = [pc EXCEPT ![self] = "Done"]
                /\ slot' = slot

Client(self) == Check(self) \/ Gap(self) \/ Insert(self)

(* Allow infinite stuttering to prevent deadlock on termination. *)
Terminating == /\ \A self \in ProcSet: pc[self] = "Done"
               /\ UNCHANGED vars

Next == (\E self \in Clients: Client(self))
           \/ Terminating

Spec == Init /\ [][Next]_vars

Termination == <>(\A self \in ProcSet: pc[self] = "Done")

\* END TRANSLATION 
====
