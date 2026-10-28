// "Choose from contacts" for personal emergency numbers.
//
// The system contact picker shows the person's address book in a screen the
// app can't see; the app only receives the one contact they tap. Only its
// name and the chosen number are kept (on the phone, never sent anywhere).
//
// Uses the legacy API on purpose: on iOS it returns the picked contact
// straight from the system picker, with no contacts permission. (The new
// class API only returns an id, and reading it needs full access.) Android
// has no such picker: reading the picked contact needs READ_CONTACTS, asked
// right before the picker opens.

import * as Contacts from "expo-contacts/legacy";
import { Platform } from "react-native";

import { MAX_CONTACT_NAME, normalizePhoneNumber } from "@/lib/emergency";

export type PickedNumber = { label: string | null; number: string };
export type PickedContact = { name: string; numbers: PickedNumber[] };

export type PickContactResult =
  | { ok: true; contact: PickedContact }
  | { ok: false; reason: "cancelled" | "denied" | "blocked" | "unavailable" };

/** iOS stores built-in labels as "_$!<Mobile>!$_". */
function cleanLabel(label: string | undefined): string | null {
  const text = label?.replace(/^_\$!<(.*)>!\$_$/, "$1").trim();
  return text ? text : null;
}

function toPicked(contact: Contacts.Contact): PickedContact {
  const name = (
    contact.name ||
    [contact.firstName, contact.lastName].filter(Boolean).join(" ") ||
    contact.company ||
    ""
  )
    .trim()
    .slice(0, MAX_CONTACT_NAME);

  const seen = new Set<string>();
  const numbers: PickedNumber[] = [];
  for (const phone of contact.phoneNumbers ?? []) {
    const number = normalizePhoneNumber(phone.number ?? phone.digits ?? "");
    if (!number || seen.has(number)) continue;
    seen.add(number);
    numbers.push({ label: cleanLabel(phone.label), number });
  }
  return { name, numbers };
}

export async function pickContact(): Promise<PickContactResult> {
  try {
    if (Platform.OS === "android") {
      let permission = await Contacts.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        permission = await Contacts.requestPermissionsAsync();
      }
      if (!permission.granted) {
        return {
          ok: false,
          reason: permission.canAskAgain ? "denied" : "blocked",
        };
      }
    }
    const contact = await Contacts.presentContactPickerAsync();
    if (!contact) return { ok: false, reason: "cancelled" };
    return { ok: true, contact: toPicked(contact) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
