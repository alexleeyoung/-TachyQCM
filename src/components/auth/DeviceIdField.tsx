"use client";

import { useDeviceId } from "@/hooks/use-device-id";

/** Hidden field carrying this browser's device id (also sets the tq_device cookie). */
export function DeviceIdField() {
  const deviceId = useDeviceId();
  return <input type="hidden" name="deviceId" value={deviceId} />;
}
