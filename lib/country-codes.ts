// Country calling codes for phone-number dropdowns.
// "+1" covers the US, Canada and the Bahamas (242 is part of the number itself).

export interface CountryCode {
    code: string;   // value stored in the database, e.g. "+1"
    label: string;  // text shown in the dropdown
}

export const COUNTRY_CODES: CountryCode[] = [
    { code: "+1", label: "+1 (Bahamas / US / Canada)" },
    { code: "+44", label: "+44 (United Kingdom)" },
    { code: "+91", label: "+91 (India)" },
    { code: "+1246", label: "+1246 (Barbados)" },
    { code: "+1876", label: "+1876 (Jamaica)" },
    { code: "+1868", label: "+1868 (Trinidad & Tobago)" },
    { code: "+1784", label: "+1784 (St Vincent)" },
    { code: "+1758", label: "+1758 (St Lucia)" },
    { code: "+1473", label: "+1473 (Grenada)" },
    { code: "+1441", label: "+1441 (Bermuda)" },
    { code: "+1345", label: "+1345 (Cayman Islands)" },
    { code: "+1649", label: "+1649 (Turks & Caicos)" },
    { code: "+1809", label: "+1809 (Dominican Republic)" },
    { code: "+52", label: "+52 (Mexico)" },
    { code: "+53", label: "+53 (Cuba)" },
    { code: "+501", label: "+501 (Belize)" },
    { code: "+506", label: "+506 (Costa Rica)" },
    { code: "+507", label: "+507 (Panama)" },
    { code: "+509", label: "+509 (Haiti)" },
    { code: "+54", label: "+54 (Argentina)" },
    { code: "+55", label: "+55 (Brazil)" },
    { code: "+56", label: "+56 (Chile)" },
    { code: "+57", label: "+57 (Colombia)" },
    { code: "+33", label: "+33 (France)" },
    { code: "+34", label: "+34 (Spain)" },
    { code: "+39", label: "+39 (Italy)" },
    { code: "+49", label: "+49 (Germany)" },
    { code: "+31", label: "+31 (Netherlands)" },
    { code: "+27", label: "+27 (South Africa)" },
    { code: "+234", label: "+234 (Nigeria)" },
    { code: "+254", label: "+254 (Kenya)" },
    { code: "+971", label: "+971 (UAE)" },
    { code: "+966", label: "+966 (Saudi Arabia)" },
    { code: "+92", label: "+92 (Pakistan)" },
    { code: "+880", label: "+880 (Bangladesh)" },
    { code: "+94", label: "+94 (Sri Lanka)" },
    { code: "+63", label: "+63 (Philippines)" },
    { code: "+65", label: "+65 (Singapore)" },
    { code: "+60", label: "+60 (Malaysia)" },
    { code: "+61", label: "+61 (Australia)" },
    { code: "+64", label: "+64 (New Zealand)" },
    { code: "+86", label: "+86 (China)" },
    { code: "+81", label: "+81 (Japan)" },
];
