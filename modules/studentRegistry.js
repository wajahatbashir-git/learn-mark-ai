/**
 * LearnMark AI — Student Registry
 * Master list of valid students for validation.
 */

const VALID_STUDENTS = [
  { name: "WAJAHAT BASHIR", studentId: "25CA3325" },
  { name: "NUMAN NISAR", studentId: "25CA3316" },
  { name: "SHAHID RAZAQ", studentId: "25CA3326" },
  { name: "FARHAN SHEIKH", studentId: "25PY4496" },
  { name: "HASEEB YOUSUF", studentId: "25EY7716" },
  { name: "ZAFAR IQBAL", studentId: "25CA3301" },
  { name: "FAIZAN PALA", studentId: "25HY6615" },
  { name: "NASIR PALA", studentId: "25HY6616" },
  { name: "MUNEEB BASHIR", studentId: "25BT0019" },
  { name: "SAHIL ASHRAF", studentId: "25CH8810" }
];

/**
 * Validate student details
 * @param {string} name 
 * @param {string} studentId 
 * @returns {{ valid: boolean, error: string|null }}
 */
function validateStudent(name, studentId) {
  const sName = name.trim().toUpperCase();
  const sId = studentId.trim().toUpperCase();

  const student = VALID_STUDENTS.find(s => s.studentId === sId);

  if (!student) {
    return { valid: false, error: "Student ID not found in registry." };
  }

  if (student.name !== sName) {
    return { valid: false, error: "Name does not match the registered ID." };
  }

  return { valid: true, error: null };
}

module.exports = {
  VALID_STUDENTS,
  validateStudent
};
