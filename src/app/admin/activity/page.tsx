import AdminTablePage from "@/src/@modules/dashboard/admin/AdminTablePage";
export default function Page(){return <AdminTablePage title="Admin activity" endpoint="/activity" columns={[["createdAt","Time"],["action","Event"],["actorUserId","Admin ID"],["targetType","Target type"],["targetId","Target ID"],["outcome","Outcome"],["errorCode","Error"]]}/>;}
