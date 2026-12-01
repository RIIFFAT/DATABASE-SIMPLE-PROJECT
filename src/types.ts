export type UserRole = 'admin' | 'student';

export interface AuthUser {
  id: number;
  role: UserRole;
  full_name: string;
  email: string;
  username?: string;
  role_title?: string;
  phone?: string;
  student_uid?: string;
  roll_number?: string;
  registration_no?: string;
  dept_code?: string;
  dept_name?: string;
  program?: string;
  batch?: string;
  session_year?: string;
  gender?: string;
  admission_date?: string;
  account_status?: string;
  last_login_at?: string | null;
}

export interface Department {
  id: number;
  dept_code: string;
  dept_name: string;
  faculty_name: string;
  head_name: string;
  status: 'ACTIVE' | 'INACTIVE';
  student_count?: number;
  total_billed?: number;
  total_collected?: number;
}

export interface Semester {
  id: number;
  semester_code: string;
  semester_name: string;
  academic_year: number;
  start_date: string;
  end_date: string;
  is_active: number;
  invoice_count?: number;
  collected_amount?: number;
}

export interface StudentRecord {
  id: number;
  student_uid: string;
  full_name: string;
  roll_number: string;
  registration_no: string;
  department_id: number;
  dept_code: string;
  dept_name: string;
  program: string;
  batch: string;
  session_year: string;
  email: string;
  phone: string;
  gender: 'Male' | 'Female' | 'Other';
  admission_date: string;
  account_status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  total_billed?: number;
  total_paid?: number;
  total_due?: number;
}

export interface FeeCategory {
  id: number;
  category_code: string;
  category_name: string;
  description: string;
  is_mandatory: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface FeeStructure {
  id: number;
  department_id: number;
  semester_id: number;
  fee_category_id: number;
  dept_code: string;
  dept_name: string;
  semester_code: string;
  semester_name: string;
  category_code: string;
  category_name: string;
  program: string;
  batch: string;
  amount: number;
  effective_from: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface InvoiceSummary {
  invoice_id: number;
  invoice_number: string;
  student_id: number;
  student_uid: string;
  student_name: string;
  roll_number: string;
  registration_no: string;
  batch: string;
  program: string;
  department_id: number;
  dept_code: string;
  dept_name: string;
  semester_id: number;
  semester_code: string;
  semester_name: string;
  academic_year: number;
  invoice_date: string;
  due_date: string;
  total_amount: number;
  computed_paid_amount: number;
  computed_due_amount: number;
  payment_status: 'PAID' | 'PARTIAL' | 'UNPAID';
  is_overdue: number;
}

export interface InvoiceItem {
  id: number;
  invoice_id: number;
  fee_category_id: number;
  category_code: string;
  category_name: string;
  description: string;
  amount: number;
}

export interface PaymentRecord {
  id: number;
  payment_uid: string;
  receipt_number: string;
  verification_code: string;
  invoice_id: number;
  invoice_number: string;
  student_id: number;
  student_uid?: string;
  student_name?: string;
  roll_number?: string;
  dept_code?: string;
  dept_name?: string;
  semester_name?: string;
  payment_amount: number;
  previous_paid_amount: number;
  remaining_after_payment: number;
  payment_date: string;
  payment_method: 'Cash' | 'Bank Transfer' | 'bKash' | 'Nagad' | 'Other MFS';
  transaction_reference: string | null;
  verification_status: 'VERIFIED' | 'PENDING' | 'REJECTED';
  verified_by_name?: string | null;
  verified_at?: string | null;
  remarks?: string | null;
  created_at: string;
}

export interface ReceiptDetail extends PaymentRecord {
  registration_no: string;
  program: string;
  batch: string;
  invoice_date: string;
  due_date: string;
  invoice_total: number;
  current_invoice_paid: number;
  current_invoice_due: number;
  academic_year: number;
  recorded_by_name?: string | null;
}

export interface AuditLog {
  id: number;
  payment_id: number;
  payment_uid: string;
  receipt_number: string;
  invoice_number: string;
  action_type: string;
  old_status: string | null;
  new_status: string | null;
  old_amount: number | null;
  new_amount: number | null;
  actor_name: string | null;
  details: string;
  created_at: string;
}
