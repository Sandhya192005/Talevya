export function cameraError(name: string) {
  switch (name) {
    case 'NotAllowedError': return 'Camera access is blocked. Allow it in your browser settings, or upload a picture.';
    case 'NotFoundError': return 'No camera was found. Upload a picture instead.';
    case 'NotReadableError': return 'Another app is using the camera. Close it and try again.';
    case 'Insecure': return 'The camera needs a secure (HTTPS) address. Upload a picture instead.';
    default: return 'The camera is not available. Upload a picture instead.';
  }
}
