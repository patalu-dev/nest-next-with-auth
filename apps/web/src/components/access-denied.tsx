import { ShieldAlert } from 'lucide-react';

export function AccessDenied() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-muted/30 p-8 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
          <ShieldAlert className="h-10 w-10 text-red-500" />
        </div>
        <h2 className="mb-3 text-2xl font-bold text-foreground">
          Truy cập bị từ chối
        </h2>
        <p className="leading-relaxed text-muted-foreground">
          Bạn không có quyền truy cập vào chức năng này.
          <br />
          Vui lòng liên hệ quản trị viên để được cấp quyền.
        </p>
      </div>
    </div>
  );
}
