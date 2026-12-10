import AdminTablePage from "@/src/@modules/dashboard/admin/AdminTablePage";
export default function Page(){return <AdminTablePage title="Attendance intervals" endpoint="/participants" columns={[["meetingId","Meeting ID"],["displayName","Participant"],["participantType","Type"],["joinedAt","Joined"],["leftAt","Left"],["durationSeconds","Duration (sec)"],["incomplete","Incomplete"]]}/>;}
