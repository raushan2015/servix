// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * A fresh Debian/Ubuntu NUT install has no device definitions. Some package
 * versions start an enumerator that synchronously restarts upsd, while upsd
 * waits for that same enumerator. Defer these new services until configuration.
 * Existing installations and existing masks are left alone. Runtime masks are
 * removed on success, failure, and interruption by this install's subshell.
 */
export const prepareNutInstall = `
if command -v apt-get >/dev/null 2>&1 && ! command -v upsd >/dev/null 2>&1 && [ ! -e /etc/nut/ups.conf ] && [ -d /run/systemd/system ]; then
  servix_nut_masks=
  servix_nut_cleanup() {
    for servix_nut_unit in $servix_nut_masks; do
      systemctl unmask --runtime "$servix_nut_unit" >/dev/null 2>&1 || true
    done
  }
  trap servix_nut_cleanup EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
  for servix_nut_unit in nut-driver-enumerator.service nut-server.service nut-monitor.service; do
    if [ ! -e "/run/systemd/system/$servix_nut_unit" ] && [ ! -L "/run/systemd/system/$servix_nut_unit" ]; then
      systemctl mask --runtime "$servix_nut_unit" || exit 1
      servix_nut_masks="$servix_nut_masks $servix_nut_unit"
    fi
  done
  echo "NUT services will be ready to start after a UPS is configured."
fi
`;
