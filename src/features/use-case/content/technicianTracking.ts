import { BadgeCheck, ClipboardList, MapPin, Send } from "lucide-react";
import { TECHNICIAN_TRACKING_PAGE } from "../../../app/pageMeta";
import { TechnicianTrackingArt } from "../art/TechnicianTrackingArt";
import type { UseCaseContent } from "../components/UseCasePage";

export const TECHNICIAN_TRACKING_CONTENT: UseCaseContent = {
  meta: TECHNICIAN_TRACKING_PAGE,
  art: TechnicianTrackingArt,
  shortLabel: "Employees",
  heading: "Assign every job to the right employee and follow it to the signed proof",
  lead: "Fenzit is a phone-first app for field-service businesses. Create each service or repair job with the skill it needs, send it to an employee's phone, and get live status, photos and the customer's signature back as proof of the work.",
  problemHeading: "Phone calls cannot run employees spread across the city",
  problem: [
    "Jobs reach your employees as phone calls, and the fault changes with every retelling.",
    "Your employees are spread across the city, and you ring each one through the day to ask where the job has reached.",
    "When the customer asks whether the repair is done, you have no photo or signature to show.",
  ],
  stepsHeading: "How an employee's job runs in Fenzit",
  steps: [
    {
      key: "create",
      icon: ClipboardList,
      title: "Create the job",
      text: "Choose the skill the job needs and the saved customer with its address and map pin, and write the fault into the job's steps.",
    },
    {
      key: "assign",
      icon: Send,
      title: "Assign the right employee",
      text: "Pick an employee whose skill matches the work, and the job reaches their phone with the steps to follow and one-tap directions to the site.",
    },
    {
      key: "track",
      icon: MapPin,
      title: "Follow status live",
      text: "The job's status changes on your phone as it happens, and location is recorded at the steps that need it — no calls through the day.",
    },
    {
      key: "proof",
      icon: BadgeCheck,
      title: "Proof of the work",
      text: "The employee adds photos of the finished work and the customer signs on the employee's phone, and PDF reports keep the month's jobs on record.",
    },
  ],
  faq: [
    {
      key: "live",
      question: "Can I see my employees on a live map?",
      answer:
        "You see each job's status change live, and Fenzit records the employee's location and distance from the site at the steps that need it. It is not a live map of employee movement through the day.",
    },
    {
      key: "directions",
      question: "How does the employee find the site?",
      answer:
        "The job carries the saved customer's address and map pin, and the employee gets one-tap directions on their phone. They do not ring the office for the address.",
    },
    {
      key: "phones",
      question: "Do employees need a separate device?",
      answer:
        "No. Employees sign in to the Fenzit app on their own phones with a phone-number OTP and see today's jobs and the steps for each one. There is no extra device to buy or manage.",
    },
    {
      key: "routes",
      question: "Can Fenzit plan the day's route for each employee?",
      answer:
        "Not yet — Fenzit does not optimise routes. You choose the jobs and the employees; each employee sees their own jobs for the day, with one-tap directions to each site.",
    },
    {
      key: "reports",
      question: "What do I get at the end of the month?",
      answer:
        "Download PDF reports for jobs and attendance. Each finished job keeps its photos and the customer's signature, and the attendance report shows the month's days and hours for every employee.",
    },
  ],
};
