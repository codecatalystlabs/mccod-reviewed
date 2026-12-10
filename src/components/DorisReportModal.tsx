import { Modal, Button } from "antd";
import React from "react";
import { useState } from "react";

function nl2br(str: string) {
   return str.replace(/\n/g, "<br />");
}

interface DorisReportModalProps {
   report: string;
}

export const DorisReportModal: React.FC<DorisReportModalProps> = ({ report }) => {
   const [visible, setVisible] = useState(false);

   const showModal = () => {
      setVisible(true);
   };

   const handleOk = (e: any) => {
      setVisible(false);
   };

   const handleCancel = (e: any) => {
      setVisible(false);
   };

   return (
      <div style={{ display: "inline-block" }}>
         <Button onClick={showModal} style={{ marginLeft: 8 }}>
            View Report
         </Button>
         <Modal title="Doris Report" visible={visible} onOk={handleOk} onCancel={handleCancel}>
            {(report || "No computation report available.").split(/\n+/).filter(Boolean).map((line, i) =>
              /age is between day/i.test(line) ? (
                <p key={i} style={{ color: "#1d4ed8", background: "#eff6ff", padding: "8px 10px", borderLeft: "4px solid #2563eb" }}>
                  Reminder: {line.replace(/^Warning:\s*/i, "")} Please check the cause. This does not block the certificate.
                </p>
              ) : (
                <p key={i} dangerouslySetInnerHTML={{ __html: nl2br(line) }}></p>
              )
            )}
         </Modal>
      </div>
   );
};
