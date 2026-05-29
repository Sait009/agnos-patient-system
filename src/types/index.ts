export type PatientStatus = 'filling' | 'inactive' | 'submitted';

export interface PatientFormData {
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  phoneNumber: string;
  email: string;
  address: string;
  preferredLanguage: string;
  nationality: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  religion: string;
}

export interface PatientSession {
  id: string;
  formData: Partial<PatientFormData>;
  status: PatientStatus;
  createdAt: number;
  lastActivityAt: number;
}
