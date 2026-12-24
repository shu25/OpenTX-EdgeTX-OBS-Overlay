#!/usr/bin/env python3
"""
OpenVR Bridge for the SteamVR stick overlay experiment.

Polls SteamVR through the legacy OpenVR Python binding and writes one compact
JSON object per line to stdout. The payload intentionally includes raw device,
pose, controller, axis, button, and selected property data so the renderer can
show everything we can currently see from SteamVR.
"""

import json
import sys
import time


def rounded(value, digits=6):
    try:
        return round(float(value), digits)
    except Exception:
        return None


def safe_call(default, fn, *args):
    try:
        return fn(*args)
    except Exception:
        return default


def get_constant(openvr, name, default=None):
    return getattr(openvr, name, default)


def device_class_name(openvr, value):
    names = {
        get_constant(openvr, "TrackedDeviceClass_Invalid"): "invalid",
        get_constant(openvr, "TrackedDeviceClass_HMD"): "hmd",
        get_constant(openvr, "TrackedDeviceClass_Controller"): "controller",
        get_constant(openvr, "TrackedDeviceClass_GenericTracker"): "tracker",
        get_constant(openvr, "TrackedDeviceClass_TrackingReference"): "tracking_reference",
        get_constant(openvr, "TrackedDeviceClass_DisplayRedirect"): "display_redirect",
    }
    return names.get(value, str(value))


def role_name(openvr, value):
    names = {
        get_constant(openvr, "TrackedControllerRole_Invalid"): "invalid",
        get_constant(openvr, "TrackedControllerRole_LeftHand"): "left",
        get_constant(openvr, "TrackedControllerRole_RightHand"): "right",
        get_constant(openvr, "TrackedControllerRole_OptOut"): "opt_out",
        get_constant(openvr, "TrackedControllerRole_Treadmill"): "treadmill",
        get_constant(openvr, "TrackedControllerRole_Stylus"): "stylus",
    }
    return names.get(value, str(value))


def tracking_result_name(openvr, value):
    names = {
        get_constant(openvr, "TrackingResult_Uninitialized"): "uninitialized",
        get_constant(openvr, "TrackingResult_Calibrating_InProgress"): "calibrating",
        get_constant(openvr, "TrackingResult_Calibrating_OutOfRange"): "calibrating_out_of_range",
        get_constant(openvr, "TrackingResult_Running_OK"): "running_ok",
        get_constant(openvr, "TrackingResult_Running_OutOfRange"): "running_out_of_range",
    }
    return names.get(value, str(value))


def matrix_to_rows(matrix):
    rows = []
    try:
        raw = matrix.m
        for row in raw:
            rows.append([rounded(value, 4) for value in row])
    except Exception:
        return []
    return rows


def vector3_to_list(vector):
    return [
        rounded(getattr(vector, "v", [0, 0, 0])[0], 4),
        rounded(getattr(vector, "v", [0, 0, 0])[1], 4),
        rounded(getattr(vector, "v", [0, 0, 0])[2], 4),
    ]


def pose_to_dict(openvr, pose):
    if pose is None:
        return None

    return {
        "valid": bool(getattr(pose, "bPoseIsValid", False)),
        "connected": bool(getattr(pose, "bDeviceIsConnected", False)),
        "tracking_result": int(getattr(pose, "eTrackingResult", -1)),
        "tracking_result_name": tracking_result_name(openvr, getattr(pose, "eTrackingResult", -1)),
        "matrix": matrix_to_rows(getattr(pose, "mDeviceToAbsoluteTracking", None)),
        "velocity": vector3_to_list(getattr(pose, "vVelocity", None)),
        "angular_velocity": vector3_to_list(getattr(pose, "vAngularVelocity", None)),
    }


def axis_pairs(state):
    return [{"x": rounded(axis.x), "y": rounded(axis.y)} for axis in state.rAxis]


def best_stick_axis(axes):
    if not axes:
        return 0.0, 0.0, -1

    best_index = -1
    best_score = 0.0
    for index, axis in enumerate(axes):
        score = abs(axis["x"] or 0) + abs(axis["y"] or 0)
        if score > best_score:
            best_score = score
            best_index = index

    if best_index < 0:
        return 0.0, 0.0, -1

    axis = axes[best_index]
    return axis["x"], axis["y"], best_index


def selected_properties(vr_system, openvr, device_index):
    specs = [
        ("serial", "Prop_SerialNumber_String", "string"),
        ("model", "Prop_ModelNumber_String", "string"),
        ("render_model", "Prop_RenderModelName_String", "string"),
        ("manufacturer", "Prop_ManufacturerName_String", "string"),
        ("tracking_system", "Prop_TrackingSystemName_String", "string"),
        ("controller_type", "Prop_ControllerType_String", "string"),
        ("input_profile_path", "Prop_InputProfilePath_String", "string"),
        ("battery", "Prop_DeviceBatteryPercentage_Float", "float"),
        ("is_charging", "Prop_DeviceIsCharging_Bool", "bool"),
        ("firmware_version", "Prop_FirmwareVersion_Uint64", "uint64"),
        ("hardware_revision", "Prop_HardwareRevision_Uint64", "uint64"),
    ]

    props = {}
    for out_name, const_name, prop_type in specs:
        prop = get_constant(openvr, const_name)
        if prop is None:
            continue

        if prop_type == "string":
            value = safe_call("", vr_system.getStringTrackedDeviceProperty, device_index, prop)
        elif prop_type == "float":
            value = rounded(safe_call(0.0, vr_system.getFloatTrackedDeviceProperty, device_index, prop), 4)
        elif prop_type == "bool":
            value = bool(safe_call(False, vr_system.getBoolTrackedDeviceProperty, device_index, prop))
        elif prop_type == "uint64":
            value = int(safe_call(0, vr_system.getUint64TrackedDeviceProperty, device_index, prop))
        else:
            value = None

        props[out_name] = value

    return props


def controller_state(vr_system, device_index):
    result, state = safe_call((False, None), vr_system.getControllerState, device_index)
    if not result or state is None:
        return {
            "available": False,
            "packet_num": 0,
            "axes": [],
            "best_axis_index": -1,
            "best_x": 0.0,
            "best_y": 0.0,
            "button_pressed": 0,
            "button_touched": 0,
        }

    axes = axis_pairs(state)
    x, y, best_index = best_stick_axis(axes)
    return {
        "available": True,
        "packet_num": int(getattr(state, "unPacketNum", 0)),
        "axes": axes,
        "best_axis_index": best_index,
        "best_x": x,
        "best_y": y,
        "button_pressed": int(getattr(state, "ulButtonPressed", 0)),
        "button_touched": int(getattr(state, "ulButtonTouched", 0)),
    }


def read_device(vr_system, openvr, device_index, pose):
    connected = bool(safe_call(False, vr_system.isTrackedDeviceConnected, device_index))
    device_class = int(safe_call(0, vr_system.getTrackedDeviceClass, device_index))
    role = int(safe_call(0, vr_system.getControllerRoleForTrackedDeviceIndex, device_index))
    state = controller_state(vr_system, device_index)

    return {
        "index": device_index,
        "connected": connected,
        "class": device_class,
        "class_name": device_class_name(openvr, device_class),
        "role": role,
        "role_name": role_name(openvr, role),
        "properties": selected_properties(vr_system, openvr, device_index),
        "pose": pose_to_dict(openvr, pose),
        "controller_state": state,
    }


def read_role_controller(vr_system, openvr, role):
    index = safe_call(openvr.k_unTrackedDeviceIndexInvalid, vr_system.getTrackedDeviceIndexForControllerRole, role)
    if index == openvr.k_unTrackedDeviceIndexInvalid:
        return {
            "connected": False,
            "device_index": -1,
            "axis_index": -1,
            "x": 0.0,
            "y": 0.0,
        }

    state = controller_state(vr_system, index)
    return {
        "connected": state["available"],
        "device_index": index,
        "axis_index": state["best_axis_index"],
        "x": state["best_x"],
        "y": state["best_y"],
    }


def main():
    try:
        import openvr
    except ImportError:
        print(json.dumps({
            "error": "openvr_not_installed",
            "message": "Python openvr package is not installed. Run: pip install openvr"
        }), flush=True)
        sys.exit(1)

    if "--test" in sys.argv:
        print(json.dumps({"status": "test_ok", "message": "openvr package found"}), flush=True)
        sys.exit(0)

    vr_system = None

    try:
        vr_system = openvr.init(openvr.VRApplication_Background)
        print(json.dumps({"status": "connected", "message": "Connected to SteamVR"}), flush=True)
    except openvr.OpenVRError as e:
        print(json.dumps({
            "error": "steamvr_not_running",
            "message": f"Failed to connect to SteamVR: {str(e)}"
        }), flush=True)
        sys.exit(1)

    max_devices = int(getattr(openvr, "k_unMaxTrackedDeviceCount", 16))
    poll_interval = 1.0 / 30.0

    try:
        while True:
            poses = safe_call(
                [],
                vr_system.getDeviceToAbsoluteTrackingPose,
                openvr.TrackingUniverseStanding,
                0,
                max_devices
            )

            devices = []
            for index in range(max_devices):
                pose = poses[index] if index < len(poses) else None
                connected = safe_call(False, vr_system.isTrackedDeviceConnected, index)
                pose_connected = bool(getattr(pose, "bDeviceIsConnected", False)) if pose is not None else False
                if not connected and not pose_connected:
                    continue
                devices.append(read_device(vr_system, openvr, index, pose))

            left = read_role_controller(vr_system, openvr, openvr.TrackedControllerRole_LeftHand)
            right = read_role_controller(vr_system, openvr, openvr.TrackedControllerRole_RightHand)

            data = {
                "type": "input",
                "timestamp": rounded(time.time(), 3),
                "device_count": len(devices),
                "devices": devices,
                "lx": left["x"],
                "ly": left["y"],
                "rx": right["x"],
                "ry": right["y"],
                "left_connected": left["connected"],
                "right_connected": right["connected"],
                "left_axis_index": left["axis_index"],
                "right_axis_index": right["axis_index"],
                "left_device_index": left["device_index"],
                "right_device_index": right["device_index"],
            }

            print(json.dumps(data, separators=(",", ":")), flush=True)
            time.sleep(poll_interval)

    except KeyboardInterrupt:
        pass
    except BrokenPipeError:
        pass
    finally:
        if vr_system is not None:
            openvr.shutdown()


if __name__ == "__main__":
    main()
