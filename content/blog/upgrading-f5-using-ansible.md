---
title: "Upgrading F5 using Ansible"
date: 2019-12-14
draft: false
description: "Upgrading load balancers by hand is slow and easy to get wrong. Here I turn the upgrade into an Ansible playbook that only touches the standby unit, takes backups, waits for a person to approve, then installs the new version and verifies it."
---

### A. Install required packages
1. Install Pip

        # curl https://bootstrap.pypa.io/get-pip.py -o get-pip.py
        # python get-pip.py --user

2. Install Ansible
          
         # python -m pip install ansible

3. Install F5 Modules (v1) for Ansible and F5 SDK for Python
    
        # ansible-galaxy collection install f5networks.f5_modules
        # pip install f5-sdk

---

### B. Create the playbook

The following playbook will check if the unit is in standby state and if so, then it will do the following;
1. Prompt for the BIGIP version that you want to install (assuming ISO is located in /Users/xxx/Downloads/) and the volume to install it on
2. Stop if the chosen volume is the one that is currently running
3. Verify the running configuration
4. Download a configuration backup to user's Downloads folder
5. Download a qkview to user's Downloads folder
6. Upload the ISO image from user's Download folder to BIGIP (in /shared/images)
7. Show the result of the configuration check and wait for confirmation
8. Install the ISO to the volume, make the volume active on boot and restart to the new version
9. Verify that the unit is running the new version

All the tasks run on the control node and talk to BIG-IP over its REST API, so `tmsh` commands go through `bigip_command`. The inventory hostname must be the FQDN or IP of the BIG-IP management interface. Keep `f5_password` in an Ansible Vault file.

```
---
# upgrade.yaml

- name: Upgrade F5
  hosts: all
  connection: local
  gather_facts: false
  collections:
    - f5networks.f5_modules

  vars:
    provider:
      server: "{{ inventory_hostname }}"
      server_port: 443
      user: ansible
      password: "{{ f5_password }}"
      validate_certs: yes

  vars_prompt:
    - name: version
      prompt: "Type ISO version (i.e. 13.1.3-0.0.6)"
      private: no
    - name: volume
      prompt: "Type the volume to install on, not the active one (i.e. HD1.2)"
      private: no

  tasks:

    # Pre upgrade tasks
    - name: "Task 1: Check failover state"
      bigip_command:
        commands: show sys failover
        provider: "{{ provider }}"
      register: failover_state

    - block:
      - name: "Task 2: Get software volumes"
        bigip_command:
          commands: show sys software status
          provider: "{{ provider }}"
        register: software

      - name: "Task 3: Stop if the volume is active"
        assert:
          that:
            - >-
              volume not in software.stdout[0] or
              software.stdout[0] is search(volume ~ '\s+BIG-IP\s+\S+\s+\S+\s+no\s')
          fail_msg: "{{ volume }} is the active volume, choose another one"

      - name: "Task 4: Check running config"
        bigip_command:
          commands: load sys config verify
          provider: "{{ provider }}"
        register: config_check

      - name: "Task 5: Get current time"
        command: date "+%Y_%m_%d_%H%M"
        register: date
        changed_when: false

      - name: "Task 6: Download a new UCS"
        bigip_ucs_fetch:
          src: "{{ inventory_hostname + '-' + date.stdout + '-backup.ucs' }}"
          dest: "{{ '/Users/xxx/Downloads/' + inventory_hostname + '-' + date.stdout + '.ucs' }}"
          provider: "{{ provider }}"

      - name: "Task 7: Download a qkview"
        bigip_qkview:
          asm_request_log: yes
          exclude:
            - audit
            - secure
          dest: "{{ '/Users/xxx/Downloads/' + inventory_hostname + '-' + date.stdout + '.qkview' }}"
          provider: "{{ provider }}"

      - name: "Task 8: Upload image to F5"
        bigip_software_image:
          image: "{{ '/Users/xxx/Downloads/BIGIP-' + version + '.iso' }}"
          provider: "{{ provider }}"

      - name: "Task 9: Show the result of the config check"
        debug:
          var: config_check.stdout_lines

      - name: "Task 10: Wait for confirmation"
        pause:
          prompt: "Review the config check, then press Enter to upgrade or Ctrl+C and A to abort"

      # Upgrade
      - name: "Task 11: Install BIG-IP and reboot to the new volume"
        bigip_software_install:
          image: "{{ 'BIGIP-' + version + '.iso' }}"
          state: activated
          volume: "{{ volume }}"
          provider: "{{ provider }}"

      # Post upgrade tasks
      - name: "Task 12: Wait for BIG-IP to be ready"
        bigip_wait:
          timeout: 900
          provider: "{{ provider }}"

      - name: "Task 13: Verify the running version"
        bigip_command:
          commands: show sys version
          wait_for: "result[0] contains {{ version.split('-')[0] }}"
          provider: "{{ provider }}"

      when: "'standby' in failover_state.stdout[0]"
```

`bigip_software_install` waits until the installation is completed and the unit is running from the new volume. It has no time limit, so if it does not return, check the installation from the console.

---

### Run the playbook

        # ansible-playbook -i bigip_hosts upgrade.yaml --ask-vault-pass

Upgrade the standby unit, fail over and test the applications, then run the playbook again for the other unit.
